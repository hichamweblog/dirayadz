import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { resolveMindmapNodeSummary } from '#/features/learning/logic/mindmap'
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
import {
  buildReviewQueue,
  MAX_DAILY_MAX_CARDS,
  MAX_DAILY_NEW_CARDS,
  MIN_DAILY_MAX_CARDS,
  MIN_DAILY_NEW_CARDS,
  NEW_CARDS_PER_DAY,
  normalizeReviewLimits,
  remainingNewCardBudget,
  safeReadDailyNewLimit,
} from '#/lib/fsrs/policy'
import type { Json } from '#/lib/supabase/database.types'
import { isMissingSchemaResource } from '#/lib/supabase/optional-schema'
import { createSupabaseAdminClient } from '#/lib/supabase/server'
import {
  assertAccessible,
  getActiveSeason,
  isOwnerAccount,
  loadUnitAccess,
  visibleStatuses,
} from './access'
import { loadUnitHeaderSummary } from './pillar'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

function asStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : []
}

function asStringMatrix(value: unknown): string[][] {
  if (!Array.isArray(value)) return []
  return value.map((row) =>
    Array.isArray(row) ? row.map((cell) => (typeof cell === 'string' ? cell : '')) : [],
  )
}

/** حصة البطاقات الجديدة يقرّرها الخادم (app_settings) لا المتصفّح. */
async function readNewCardLimit(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
): Promise<number> {
  return safeReadDailyNewLimit(() =>
    admin.from('app_settings').select('value').eq('key', 'learning_sessions').maybeSingle(),
  )
}

async function readUserReviewLimits(
  supabase: Awaited<ReturnType<typeof requireUser>>['supabase'],
  admin: ReturnType<typeof createSupabaseAdminClient>,
  userId: string,
): Promise<{ dailyNew: number; dailyMax: number }> {
  const defaultNew = admin ? await readNewCardLimit(admin) : NEW_CARDS_PER_DAY
  const profileRes = await supabase
    .from('profiles')
    .select('review_daily_new_limit, review_daily_max_cards')
    .eq('id', userId)
    .maybeSingle()
  if (profileRes.error) {
    if (isMissingSchemaResource(profileRes.error)) {
      return normalizeReviewLimits(undefined, defaultNew)
    }
    throw toAppError(profileRes.error)
  }
  return normalizeReviewLimits(
    {
      dailyNew: profileRes.data?.review_daily_new_limit,
      dailyMax: profileRes.data?.review_daily_max_cards,
    },
    defaultNew,
  )
}
const REVIEW_CARDS_PAGE_SIZE = 500

export type MindmapNodeView = {
  id: string
  parentId: string | null
  title: string
  summaryContent: string | null
  memorizationId: string | null
  nodeIds: string[]
}
export type MemorizationView = {
  id: string
  title: string | null
  body: string
  isOfficialConceptual: boolean
  hiddenPhrases: string[]
}
export type UnitFlashcardView = {
  id: string
  front: string
  back: string
}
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

      const mindmapId = mindmap.data?.id ?? '00000000-0000-0000-0000-000000000000'
      const [
        mindmapNodesExt,
        memorizationExt,
        summaryTablesRes,
        knowledgeNodesExt,
        cards,
        states,
        introduced,
        unitProgressRes,
        headerSummary,
      ] = await Promise.all([
        context.supabase
          .from('mindmap_nodes')
          .select('id, parent_id, title, summary_content, memorization_id, node_ids, position')
          .eq('mindmap_id', mindmapId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('memorization_summaries')
          .select(
            'id, title, body, emphasis, is_official_conceptual, hidden_phrases, node_ids, position',
          )
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .eq('show_in_memorize', true)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('content_tables')
          .select('id, section_id, table_type, title, header, rows, is_comparison_matrix')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .in('table_type', ['memorization_summary', 'memory_summary'])
          .order('position', { ascending: true }),
        context.supabase
          .from('knowledge_nodes')
          .select('id, core_summary')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false),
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
        context.supabase
          .from('user_unit_progress')
          .select('last_tab, last_item_id')
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId)
          .maybeSingle(),
        loadUnitHeaderSummary({
          supabase: context.supabase,
          userId: context.userId,
          seasonId: access.season.id,
          unitId: data.unitId,
          isOwner: access.isOwner,
          statuses,
        }),
      ])

      for (const result of [summaryTablesRes, cards, states, introduced, unitProgressRes]) {
        if (result.error) throw toAppError(result.error)
      }

      let rawMindmapNodes: Array<{
        id: string
        parent_id: string | null
        title: string
        summary_content?: string | null
        memorization_id?: string | null
        node_ids?: unknown
      }> = []
      if (mindmapNodesExt.error) {
        if (!isMissingSchemaResource(mindmapNodesExt.error)) throw toAppError(mindmapNodesExt.error)
        const fallback = await context.supabase
          .from('mindmap_nodes')
          .select('id, parent_id, title, node_ids, position')
          .eq('mindmap_id', mindmapId)
          .eq('is_deleted', false)
          .order('position', { ascending: true })
        if (fallback.error) throw toAppError(fallback.error)
        rawMindmapNodes = fallback.data ?? []
      } else {
        rawMindmapNodes = mindmapNodesExt.data ?? []
      }

      let rawMemorization: Array<{
        id: string
        title?: string | null
        body: string
        is_official_conceptual?: boolean | null
        hidden_phrases?: unknown
        node_ids?: unknown
      }> = []
      if (memorizationExt.error) {
        if (!isMissingSchemaResource(memorizationExt.error)) throw toAppError(memorizationExt.error)
        const fallback = await context.supabase
          .from('memorization_summaries')
          .select('id, body, node_ids, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true })
        if (fallback.error) throw toAppError(fallback.error)
        rawMemorization = fallback.data ?? []
      } else {
        rawMemorization = memorizationExt.data ?? []
      }

      const nodeSummariesById = new Map<string, string>()
      if (knowledgeNodesExt.error) {
        if (!isMissingSchemaResource(knowledgeNodesExt.error)) {
          throw toAppError(knowledgeNodesExt.error)
        }
      } else {
        for (const kn of knowledgeNodesExt.data ?? []) {
          if (typeof kn.core_summary === 'string' && kn.core_summary.trim()) {
            nodeSummariesById.set(kn.id, kn.core_summary)
          }
        }
      }

      const mappedMemorization = rawMemorization.map((row) => ({
        id: row.id,
        title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : null,
        body: row.body,
        isOfficialConceptual: row.is_official_conceptual !== false,
        hiddenPhrases: asStringList(row.hidden_phrases),
        nodeIds: asStringList(row.node_ids),
      }))
      const officialMemorization: MemorizationView[] = mappedMemorization
        .filter((row) => row.isOfficialConceptual)
        .map(({ id, title, body, isOfficialConceptual, hiddenPhrases }) => ({
          id,
          title,
          body,
          isOfficialConceptual,
          hiddenPhrases,
        }))

      const memorizationById = new Map(
        mappedMemorization.map((row) => [row.id, { title: row.title, body: row.body }]),
      )
      const memorizationByNodeId = new Map<string, string[]>()
      for (const row of mappedMemorization) {
        const text = row.title ? `${row.title}\n${row.body}` : row.body
        for (const nodeId of row.nodeIds) {
          const list = memorizationByNodeId.get(nodeId)
          if (list) list.push(text)
          else memorizationByNodeId.set(nodeId, [text])
        }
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

      const savedLastId = unitProgressRes.data?.last_item_id ?? null
      const matchedSavedCard =
        savedLastId && allCards.some((card) => card.id === savedLastId) ? savedLastId : null
      const latestReviewed = allCards
        .filter((card) => card.lastReviewAt !== null)
        .sort((a, b) => String(b.lastReviewAt).localeCompare(String(a.lastReviewAt)))[0]
      let resumeCardId: string | null = matchedSavedCard
      if (!resumeCardId && latestReviewed) {
        const idx = allCards.findIndex((card) => card.id === latestReviewed.id)
        resumeCardId = allCards[idx + 1]?.id ?? latestReviewed.id
      }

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
        pillarProgress: headerSummary.pillarProgress,
        nextUnit: headerSummary.nextUnit,
        resumeCardId,
        mindmap: mindmap.data
          ? {
              title: mindmap.data.title,
              rootTitle: mindmap.data.root_title,
              nodes: rawMindmapNodes.map<MindmapNodeView>((node) => {
                const nodeIds = asStringList(node.node_ids)
                const rawSummary =
                  typeof node.summary_content === 'string' && node.summary_content.trim()
                    ? node.summary_content.trim()
                    : null
                const memorizationId =
                  typeof node.memorization_id === 'string' && node.memorization_id.trim()
                    ? node.memorization_id.trim()
                    : null
                return {
                  id: node.id,
                  parentId: node.parent_id,
                  title: node.title,
                  memorizationId,
                  nodeIds,
                  summaryContent: resolveMindmapNodeSummary(
                    { summaryContent: rawSummary, memorizationId, nodeIds },
                    { memorizationById, memorizationByNodeId, nodeSummariesById },
                  ),
                }
              }),
            }
          : null,
        memorization: officialMemorization,
        summaryTables: (summaryTablesRes.data ?? []).map((table) => ({
          id: table.id,
          sectionId: table.section_id,
          tableType: table.table_type,
          title: table.title,
          header: asStringList(table.header),
          rows: asStringMatrix(table.rows),
          isComparison: table.is_comparison_matrix,
        })),
        unitFlashcards: allCards.map<UnitFlashcardView>((card) => ({
          id: card.id,
          front: card.front,
          back: card.back,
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
    const admin = createSupabaseAdminClient()
    const [season, isOwner, limits] = await Promise.all([
      getActiveSeason(context.supabase),
      isOwnerAccount(context.supabase, context.userId),
      readUserReviewLimits(context.supabase, admin, context.userId),
    ])
    const nowIso = new Date().toISOString()

    const statuses = visibleStatuses(isOwner)
    const [dueStates, allCards, introduced, units] = await Promise.all([
      context.supabase
        .from('user_card_states')
        .select('card_id, due_at')
        .eq('user_id', context.userId)
        .eq('season_id', season.id)
        .lte('due_at', nowIso)
        .order('due_at', { ascending: true })
        .limit(MAX_DAILY_MAX_CARDS),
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
      context.supabase
        .from('user_card_states')
        .select('card_id, introduced_on')
        .eq('user_id', context.userId)
        .eq('season_id', season.id),
      context.supabase.from('units').select('id, title_ar').eq('is_deleted', false),
    ])

    for (const result of [dueStates, introduced, units]) {
      if (result.error) throw toAppError(result.error)
    }

    const seen = new Set((introduced.data ?? []).map((row) => row.card_id))
    const introducedToday = (introduced.data ?? []).filter(
      (row) => row.introduced_on === algiersDayKey(),
    ).length
    const cardById = new Map(allCards.map((card) => [card.id, card]))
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

    const freshCandidates = allCards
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

    const cards = buildReviewQueue(dueCandidates, freshCandidates, introducedToday, {
      dailyNewLimit: limits.dailyNew,
      maxCards: limits.dailyMax,
    })

    return actionSuccess({
      season,
      dueCount: dueCandidates.length,
      freshCount: cards.filter((card) => card.isNew).length,
      newBudget: remainingNewCardBudget(introducedToday, limits.dailyNew),
      limits,
      cards,
    })
  } catch (error) {
    return actionFailure(error)
  }
})

const reviewSettingsSchema = z
  .object({
    dailyNew: z.number().int().min(MIN_DAILY_NEW_CARDS).max(MAX_DAILY_NEW_CARDS),
    dailyMax: z.number().int().min(MIN_DAILY_MAX_CARDS).max(MAX_DAILY_MAX_CARDS),
  })
  .refine((v) => v.dailyMax >= v.dailyNew, {
    message: 'الحد الأقصى للجلسة يجب أن يكون أكبر أو مساويًا لعدد البطاقات الجديدة',
    path: ['dailyMax'],
  })

export const getMyReviewSettingsFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const limits = await readUserReviewLimits(
      context.supabase,
      createSupabaseAdminClient(),
      context.userId,
    )
    return actionSuccess(limits)
  } catch (error) {
    return actionFailure(error)
  }
})

export const updateMyReviewSettingsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reviewSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { supabase } = await requireUser()
      const { error } = await supabase.rpc('update_my_review_settings', {
        p_daily_new: data.dailyNew,
        p_daily_max: data.dailyMax,
      })
      if (error) {
        if (isMissingSchemaResource(error)) {
          throw new AppError(
            'SCHEMA_OUTDATED',
            'حفظ إعدادات المراجعة يتطلب تطبيق ترحيل قاعدة البيانات الأحدث أولًا.',
          )
        }
        throw toAppError(error)
      }
      return actionSuccess({ dailyNew: data.dailyNew, dailyMax: data.dailyMax })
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

      // مفتاح الخدمة شرط لازم: الجدولة تمرّ بـrecord_fsrs_review_admin وحدها،
      // إذ سحبت الهجرة 20261216091000 تنفيذ record_fsrs_review عن authenticated
      // (SEC-02). لا وجود لمسار عام احتياطي — الفشل الصريح خير من خطأ 42501 غامض.
      const admin = createSupabaseAdminClient()
      if (!admin) throw new AppError('CONFIGURATION_MISSING')

      // الحصة اليومية يقرّرها إعداد الطالب المقيّد (3..50) أو الافتراضي المخزّن في الخادم.
      const { dailyNew: newCardLimit } = await readUserReviewLimits(
        context.supabase,
        admin,
        context.userId,
      )

      if (!existing) {
        const { count, error: countError } = await context.supabase
          .from('user_card_states')
          .select('card_id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', season.id)
          .eq('introduced_on', algiersDayKey())

        if (countError) throw toAppError(countError)
        if ((count ?? 0) >= newCardLimit) throw new AppError('NEW_CARD_LIMIT_REACHED')
      }

      const currentCard = existing
        ? deserializeCard(existing.state as unknown as SerializedCard)
        : createNewCard(now)

      const scheduled = reviewCard(currentCard, data.rating, now)
      const nextCard = serializeCard(scheduled.card)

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
