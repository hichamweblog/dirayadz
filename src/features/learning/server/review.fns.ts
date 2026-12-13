import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { algiersDayKey } from '#/lib/dates'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import {
  createNewCard,
  deserializeCard,
  reviewCard,
  reviewRatingSchema,
  type SerializedCard,
  serializeCard,
} from '#/lib/fsrs/engine'
import { NEW_CARDS_PER_DAY, remainingNewCardBudget } from '#/lib/fsrs/policy'
import { assertAccessible, getActiveSeason, loadUnitAccess } from './access'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

export type MindmapNodeView = { id: string; parentId: string | null; title: string }
export type FlashcardView = {
  id: string
  front: string
  back: string
  dueAt: string | null
  lastReviewAt: string | null
  isNew: boolean
}

export const getUnitReviewFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => unitInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)
      if (!access.accessible || !access.season) {
        return actionSuccess({
          accessible: false as const,
          reason: access.reason,
          unitTitle: access.unit.title_ar,
          unitId: access.unit.id,
        })
      }
      assertAccessible(access)

      const mindmap = await context.supabase
        .from('mindmaps')
        .select('id, title, root_title')
        .eq('unit_id', data.unitId)
        .eq('is_deleted', false)
        .maybeSingle()

      if (mindmap.error) throw toAppError(mindmap.error)

      const [mindmapNodes, memorization, cards, states, introduced] = await Promise.all([
        context.supabase
          .from('mindmap_nodes')
          .select('id, parent_id, title, position')
          .eq('mindmap_id', mindmap.data?.id ?? '00000000-0000-0000-0000-000000000000')
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('memorization_summaries')
          .select('id, body, emphasis, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .eq('status', 'published')
          .order('position', { ascending: true }),
        context.supabase
          .from('flashcards')
          .select('id, front, back, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .eq('status', 'published')
          .order('position', { ascending: true }),
        context.supabase
          .from('user_card_states')
          .select('card_id, due_at, last_review_at')
          .eq('season_id', access.season.id),
        context.supabase
          .from('user_card_states')
          .select('id', { count: 'exact', head: true })
          .eq('season_id', access.season.id)
          .eq('introduced_on', algiersDayKey()),
      ])

      for (const result of [mindmapNodes, memorization, cards, states, introduced]) {
        if (result.error) throw toAppError(result.error)
      }

      const stateByCard = new Map((states.data ?? []).map((row) => [row.card_id, row]))
      const nowIso = new Date().toISOString()

      const flashcards: FlashcardView[] = (cards.data ?? []).map((card) => {
        const state = stateByCard.get(card.id)
        return {
          id: card.id,
          front: card.front,
          back: card.back,
          dueAt: state?.due_at ?? null,
          lastReviewAt: state?.last_review_at ?? null,
          isNew: !state,
        }
      })

      return actionSuccess({
        accessible: true as const,
        unitId: access.unit.id,
        unitTitle: access.unit.title_ar,
        mindmap: mindmap.data
          ? {
              title: mindmap.data.title,
              rootTitle: mindmap.data.root_title,
              nodes: (mindmapNodes.data ?? []).map<MindmapNodeView>((node) => ({
                id: node.id,
                parentId: node.parent_id,
                title: node.title,
              })),
            }
          : null,
        memorization: (memorization.data ?? []).map((row) => ({
          id: row.id,
          body: row.body,
        })),
        flashcards,
        counts: {
          due: flashcards.filter((card) => card.dueAt && card.dueAt <= nowIso).length,
          fresh: flashcards.filter((card) => card.isNew).length,
          newBudget: remainingNewCardBudget(introduced.count ?? 0),
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getReviewQueueFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const season = await getActiveSeason(context.supabase)
    const nowIso = new Date().toISOString()

    const [dueStates, allCards, introduced] = await Promise.all([
      context.supabase
        .from('user_card_states')
        .select('card_id, due_at')
        .eq('season_id', season.id)
        .lte('due_at', nowIso)
        .order('due_at', { ascending: true })
        .limit(60),
      context.supabase
        .from('flashcards')
        .select('id, front, back, unit_id')
        .eq('is_deleted', false)
        .eq('status', 'published')
        .order('position', { ascending: true }),
      context.supabase
        .from('user_card_states')
        .select('card_id, introduced_on')
        .eq('season_id', season.id),
    ])

    for (const result of [dueStates, allCards, introduced]) {
      if (result.error) throw toAppError(result.error)
    }

    const seen = new Set((introduced.data ?? []).map((row) => row.card_id))
    const introducedToday = (introduced.data ?? []).filter(
      (row) => row.introduced_on === algiersDayKey(),
    ).length
    const cardById = new Map((allCards.data ?? []).map((card) => [card.id, card]))

    const dueCards = (dueStates.data ?? []).flatMap((state) => {
      const card = cardById.get(state.card_id)
      if (!card) return []
      return [
        {
          id: card.id,
          front: card.front,
          back: card.back,
          unitId: card.unit_id,
          dueAt: state.due_at,
          isNew: false,
        },
      ]
    })

    const fresh = (allCards.data ?? [])
      .filter((card) => !seen.has(card.id))
      .slice(0, remainingNewCardBudget(introducedToday))
      .map((card) => ({
        id: card.id,
        front: card.front,
        back: card.back,
        unitId: card.unit_id,
        dueAt: null as string | null,
        isNew: true,
      }))

    return actionSuccess({
      season,
      dueCount: dueCards.length,
      freshCount: fresh.length,
      newBudget: remainingNewCardBudget(introducedToday),
      cards: [...dueCards, ...fresh],
    })
  } catch (error) {
    return actionFailure(error)
  }
})

const reviewInputSchema = z.object({
  cardId: z.string().min(2).max(32),
  rating: reviewRatingSchema,
  reviewEventId: z.string().uuid(),
})

export const reviewFlashcardFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reviewInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const season = await getActiveSeason(context.supabase)
      const now = new Date()

      const { data: card, error: cardError } = await context.supabase
        .from('flashcards')
        .select('id, unit_id')
        .eq('id', data.cardId)
        .maybeSingle()

      if (cardError) throw toAppError(cardError)
      if (!card) throw new AppError('CARD_NOT_FOUND')

      const { data: existing, error: stateError } = await context.supabase
        .from('user_card_states')
        .select('state, due_at, last_review_at')
        .eq('season_id', season.id)
        .eq('card_id', data.cardId)
        .maybeSingle()

      if (stateError) throw toAppError(stateError)

      if (!existing) {
        const { count, error: countError } = await context.supabase
          .from('user_card_states')
          .select('id', { count: 'exact', head: true })
          .eq('season_id', season.id)
          .eq('introduced_on', algiersDayKey())

        if (countError) throw toAppError(countError)
        if ((count ?? 0) >= NEW_CARDS_PER_DAY) throw new AppError('NEW_CARD_LIMIT_REACHED')
      }

      const currentCard = existing
        ? deserializeCard(existing.state as unknown as SerializedCard)
        : createNewCard(now)

      const scheduled = reviewCard(currentCard, data.rating, now)
      const nextCard = serializeCard(scheduled.card)

      const { data: rpcResult, error: rpcError } = await context.supabase.rpc(
        'record_fsrs_review',
        {
          p_card_id: data.cardId,
          p_rating: data.rating,
          p_review_event_id: data.reviewEventId,
          p_state: nextCard as unknown as never,
          p_due_at: scheduled.card.due.toISOString(),
          p_log: {
            reps: scheduled.card.reps,
            lapses: scheduled.card.lapses,
            stability: scheduled.card.stability,
            difficulty: scheduled.card.difficulty,
            rating: data.rating,
            reviewed_at: now.toISOString(),
          } as never,
          p_model_version: scheduled.modelVersion,
        },
      )

      if (rpcError) throw toAppError(rpcError)

      return actionSuccess({
        state: rpcResult,
        dueAt: scheduled.card.due.toISOString(),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
