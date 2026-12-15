import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { collectAllPages } from '#/features/learning/logic/review-cards'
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
import { buildReviewQueue, NEW_CARDS_PER_DAY, remainingNewCardBudget } from '#/lib/fsrs/policy'
import type { Json } from '#/lib/supabase/database.types'
import { createSupabaseAdminClient } from '#/lib/supabase/server'
import {
  assertAccessible,
  getActiveSeason,
  isOwnerAccount,
  loadUnitAccess,
  visibleStatuses,
} from './access'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

/** حصة البطاقات الجديدة يقرّرها الخادم (app_settings) لا المتصفّح. */
async function readNewCardLimit(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
): Promise<number> {
  const { data, error } = await admin
    .from('app_settings')
    .select('value')
    .eq('key', 'learning_sessions')
    .maybeSingle()
  if (error) throw toAppError(error)
  const value = data?.value
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const configured = (value as Record<string, unknown>).new_card_per_day
    if (typeof configured === 'number' && Number.isFinite(configured)) {
      return Math.min(Math.max(Math.trunc(configured), 1), 100)
    }
  }
  return NEW_CARDS_PER_DAY
}
const REVIEW_CARDS_PAGE_SIZE = 500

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

      const statuses = visibleStatuses(access.isOwner)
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
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('flashcards')
          .select('id, front, back, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('user_card_states')
          .select('card_id, due_at, last_review_at')
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('user_card_states')
          .select('card_id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('introduced_on', algiersDayKey()),
      ])

      for (const result of [mindmapNodes, memorization, cards, states, introduced]) {
        if (result.error) throw toAppError(result.error)
      }

      const stateByCard = new Map((states.data ?? []).map((row) => [row.card_id, row]))
      const nowIso = new Date().toISOString()

      const allCards: FlashcardView[] = (cards.data ?? []).map((card) => {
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

      const dueCandidates = allCards
        .filter((card) => card.dueAt !== null && card.dueAt <= nowIso)
        .map((card) => ({ item: card, dueAt: card.dueAt }))
      const freshCandidates = allCards.filter((card) => card.isNew)
      const introducedToday = introduced.count ?? 0
      const queuedCards = buildReviewQueue(dueCandidates, freshCandidates, introducedToday)

      const futureDueDates = allCards
        .map((card) => card.dueAt)
        .filter((dueAt): dueAt is string => dueAt !== null && dueAt > nowIso)
        .sort()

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
        flashcards: queuedCards,
        counts: {
          due: dueCandidates.length,
          fresh: freshCandidates.length,
          newBudget: remainingNewCardBudget(introducedToday),
          total: allCards.length,
          nextDueAt: futureDueDates[0] ?? null,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getAllUnitFlashcardsFn = createServerFn({ method: 'GET' })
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

      const cards = await collectAllPages(async (offset, pageSize) => {
        const { data: pageData, error } = await context.supabase
          .from('flashcards')
          .select('id, front, back')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', visibleStatuses(access.isOwner))
          .order('position', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + pageSize - 1)

        if (error) throw toAppError(error)
        return pageData ?? []
      }, REVIEW_CARDS_PAGE_SIZE)

      return actionSuccess({
        accessible: true as const,
        cards: cards.map((card) => ({
          id: card.id,
          front: card.front,
          back: card.back,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export type AllReviewFlashcard = {
  id: string
  front: string
  back: string
  unitId: string
  unitTitle: string
}

export const getAllReviewFlashcardsFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const isOwner = await isOwnerAccount(context.supabase, context.userId)
    const statuses = visibleStatuses(isOwner)

    const [cards, units] = await Promise.all([
      collectAllPages(async (offset, pageSize) => {
        const { data, error } = await context.supabase
          .from('flashcards')
          .select('id, front, back, unit_id')
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('unit_id', { ascending: true })
          .order('position', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + pageSize - 1)

        if (error) throw toAppError(error)
        return data ?? []
      }, REVIEW_CARDS_PAGE_SIZE),
      context.supabase.from('units').select('id, title_ar').eq('is_deleted', false),
    ])

    if (units.error) throw toAppError(units.error)

    const unitTitleById = new Map((units.data ?? []).map((unit) => [unit.id, unit.title_ar]))

    return actionSuccess({
      cards: cards.map<AllReviewFlashcard>((card) => ({
        id: card.id,
        front: card.front,
        back: card.back,
        unitId: card.unit_id,
        unitTitle: unitTitleById.get(card.unit_id) ?? '',
      })),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const getReviewQueueFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const [season, isOwner] = await Promise.all([
      getActiveSeason(context.supabase),
      isOwnerAccount(context.supabase, context.userId),
    ])
    const nowIso = new Date().toISOString()

    const [dueStates, allCards, introduced, units] = await Promise.all([
      context.supabase
        .from('user_card_states')
        .select('card_id, due_at')
        .eq('user_id', context.userId)
        .eq('season_id', season.id)
        .lte('due_at', nowIso)
        .order('due_at', { ascending: true })
        .limit(60),
      context.supabase
        .from('flashcards')
        .select('id, front, back, unit_id')
        .eq('is_deleted', false)
        .in('status', visibleStatuses(isOwner))
        .order('position', { ascending: true }),
      context.supabase
        .from('user_card_states')
        .select('card_id, introduced_on')
        .eq('user_id', context.userId)
        .eq('season_id', season.id),
      context.supabase.from('units').select('id, title_ar').eq('is_deleted', false),
    ])

    for (const result of [dueStates, allCards, introduced, units]) {
      if (result.error) throw toAppError(result.error)
    }

    const seen = new Set((introduced.data ?? []).map((row) => row.card_id))
    const introducedToday = (introduced.data ?? []).filter(
      (row) => row.introduced_on === algiersDayKey(),
    ).length
    const cardById = new Map((allCards.data ?? []).map((card) => [card.id, card]))
    const unitTitleById = new Map((units.data ?? []).map((unit) => [unit.id, unit.title_ar]))

    const dueCandidates = (dueStates.data ?? []).flatMap((state) => {
      const card = cardById.get(state.card_id)
      if (!card) return []
      return [
        {
          dueAt: state.due_at,
          item: {
            id: card.id,
            front: card.front,
            back: card.back,
            unitId: card.unit_id,
            unitTitle: unitTitleById.get(card.unit_id) ?? '',
            dueAt: state.due_at,
            isNew: false,
          },
        },
      ]
    })

    const freshCandidates = (allCards.data ?? [])
      .filter((card) => !seen.has(card.id))
      .map((card) => ({
        id: card.id,
        front: card.front,
        back: card.back,
        unitId: card.unit_id,
        unitTitle: unitTitleById.get(card.unit_id) ?? '',
        dueAt: null as string | null,
        isNew: true,
      }))

    const cards = buildReviewQueue(dueCandidates, freshCandidates, introducedToday)

    return actionSuccess({
      season,
      dueCount: dueCandidates.length,
      freshCount: cards.filter((card) => card.isNew).length,
      newBudget: remainingNewCardBudget(introducedToday),
      cards,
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

      // الوصول إلى الوحدة يُتحقّق في الخادم: الدالة الإدارية لا تمرّ بـ RLS.
      const access = await loadUnitAccess(context.supabase, context.userId, card.unit_id)
      assertAccessible(access)

      const { data: existing, error: stateError } = await context.supabase
        .from('user_card_states')
        .select('state, due_at, last_review_at')
        .eq('user_id', context.userId)
        .eq('season_id', season.id)
        .eq('card_id', data.cardId)
        .maybeSingle()

      if (stateError) throw toAppError(stateError)

      if (!existing) {
        const { count, error: countError } = await context.supabase
          .from('user_card_states')
          .select('card_id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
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
      const admin = createSupabaseAdminClient()
      const newCardLimit = admin ? await readNewCardLimit(admin) : NEW_CARDS_PER_DAY

      if (!admin) {
        // بيئة بلا مفتاح خدمة: يُقبل سجلّ محسوب في الخادم عبر المسار العام.
        const { data: selfResult, error: selfError } = await context.supabase.rpc(
          'record_fsrs_review',
          {
            p_card_id: data.cardId,
            p_rating: data.rating,
            p_review_event_id: data.reviewEventId,
            p_state: nextCard as unknown as Json,
            p_due_at: scheduled.card.due.toISOString(),
            p_log: {
              reps: scheduled.card.reps,
              lapses: scheduled.card.lapses,
              stability: scheduled.card.stability,
              difficulty: scheduled.card.difficulty,
              rating: data.rating,
              reviewed_at: now.toISOString(),
            } as Json,
            p_model_version: scheduled.modelVersion,
          },
        )
        if (selfError) throw toAppError(selfError)
        return actionSuccess({ state: selfResult, dueAt: scheduled.card.due.toISOString() })
      }

      const { data: rpcResult, error: rpcError } = await admin.rpc('record_fsrs_review_admin', {
        p_user_id: context.userId,
        p_card_id: data.cardId,
        p_rating: data.rating,
        p_review_event_id: data.reviewEventId,
        p_previous_state: (existing?.state ?? null) as Json | null,
        p_next_state: nextCard as unknown as Json,
        p_due_at: scheduled.card.due.toISOString(),
        p_log: {
          reps: scheduled.card.reps,
          lapses: scheduled.card.lapses,
          stability: scheduled.card.stability,
          difficulty: scheduled.card.difficulty,
          rating: data.rating,
          reviewed_at: now.toISOString(),
        } as Json,
        p_model_version: scheduled.modelVersion,
        p_new_card_limit: newCardLimit,
      })
      if (rpcError) throw toAppError(rpcError)

      return actionSuccess({
        state: rpcResult,
        dueAt: scheduled.card.due.toISOString(),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
