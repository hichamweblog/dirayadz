import { createServerFn } from '@tanstack/react-start'
import { practiceAccuracy } from '#/features/access/logic/entitlement'
import { requireUser } from '#/features/auth/server/session'
import { algiersDayKey } from '#/lib/dates'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { remainingNewCardBudget } from '#/lib/fsrs/policy'
import { getActiveSeason, getSubscription, isOwnerAccount, visibleStatuses } from './access'

export type UnitOverview = {
  id: string
  slug: string
  appNumber: number
  title: string
  subtitle: string | null
  officialUnitNumbers: number[]
  isFree: boolean
  status: 'draft' | 'in_review' | 'published' | 'archived'
  accessible: boolean
  readingCompleted: boolean
  practice: { attempts: number; accuracy: number }
  cardsDue: number
  examAttempts: number
  lastSeenAt: string | null
  lastTab: 'lesson' | 'review' | 'practice' | 'exam' | null
}

export const getUnitsOverviewFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const season = await getActiveSeason(context.supabase)
    const [subscription, isOwner] = await Promise.all([
      getSubscription(context.supabase, context.userId, season.id),
      isOwnerAccount(context.supabase, context.userId),
    ])
    const hasActiveSubscription = subscription?.isActive ?? false

    const [unitsResult, progressResult, attemptsResult, cardsResult, examsResult] =
      await Promise.all([
        context.supabase
          .from('units')
          .select(
            'id, slug, app_number, title_ar, subtitle_ar, official_unit_numbers, is_free, status',
          )
          .in('status', visibleStatuses(isOwner))
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('user_unit_progress')
          .select('unit_id, reading_completed_at, last_seen_at, last_tab')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('practice_attempts')
          .select('unit_id, is_correct')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('user_card_states')
          .select('unit_id, due_at')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('exam_attempts')
          .select('unit_id')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
      ])

    for (const result of [unitsResult, progressResult, attemptsResult, cardsResult, examsResult]) {
      if (result.error) throw toAppError(result.error)
    }

    const progressByUnit = new Map((progressResult.data ?? []).map((row) => [row.unit_id, row]))
    const attemptsByUnit = new Map<string, { total: number; correct: number }>()
    for (const row of attemptsResult.data ?? []) {
      if (row.is_correct === null) continue
      const current = attemptsByUnit.get(row.unit_id) ?? { total: 0, correct: 0 }
      current.total += 1
      if (row.is_correct) current.correct += 1
      attemptsByUnit.set(row.unit_id, current)
    }
    const dueByUnit = new Map<string, number>()
    const nowIso = new Date().toISOString()
    for (const row of cardsResult.data ?? []) {
      if (row.due_at <= nowIso) dueByUnit.set(row.unit_id, (dueByUnit.get(row.unit_id) ?? 0) + 1)
    }
    const examByUnit = new Map<string, number>()
    for (const row of examsResult.data ?? []) {
      examByUnit.set(row.unit_id, (examByUnit.get(row.unit_id) ?? 0) + 1)
    }

    const units: UnitOverview[] = (unitsResult.data ?? []).map((unit) => {
      const progress = progressByUnit.get(unit.id)
      const attempts = attemptsByUnit.get(unit.id) ?? { total: 0, correct: 0 }
      return {
        id: unit.id,
        slug: unit.slug,
        appNumber: unit.app_number,
        title: unit.title_ar,
        subtitle: unit.subtitle_ar,
        officialUnitNumbers: unit.official_unit_numbers ?? [],
        isFree: unit.is_free,
        status: unit.status,
        accessible: unit.is_free || hasActiveSubscription || isOwner,
        readingCompleted: Boolean(progress?.reading_completed_at),
        practice: {
          attempts: attempts.total,
          accuracy: practiceAccuracy(attempts.correct, attempts.total),
        },
        cardsDue: dueByUnit.get(unit.id) ?? 0,
        examAttempts: examByUnit.get(unit.id) ?? 0,
        lastSeenAt: progress?.last_seen_at ?? null,
        lastTab: progress?.last_tab ?? null,
      }
    })

    return actionSuccess({ units, season, hasActiveSubscription, isOwner })
  } catch (error) {
    return actionFailure(error)
  }
})

export const getTodayFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const season = await getActiveSeason(context.supabase)
    const [subscription, isOwner] = await Promise.all([
      getSubscription(context.supabase, context.userId, season.id),
      isOwnerAccount(context.supabase, context.userId),
    ])
    const hasActiveSubscription = subscription?.isActive ?? false

    const [unitsResult, progressResult, attemptsResult, cardsResult, examResult, introducedResult] =
      await Promise.all([
        context.supabase
          .from('units')
          .select('id, title_ar, app_number, is_free')
          .in('status', visibleStatuses(isOwner))
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('user_unit_progress')
          .select('unit_id, last_tab, last_item_id, last_seen_at, reading_completed_at')
          .eq('user_id', context.userId)
          .eq('season_id', season.id)
          .order('last_seen_at', { ascending: false }),
        context.supabase
          .from('practice_attempts')
          .select('is_correct')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('user_card_states')
          .select('due_at')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('exam_attempts')
          .select('id, self_assessment')
          .eq('user_id', context.userId)
          .eq('season_id', season.id),
        context.supabase
          .from('user_card_states')
          .select('card_id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', season.id)
          .eq('introduced_on', algiersDayKey()),
      ])

    for (const result of [
      unitsResult,
      progressResult,
      attemptsResult,
      cardsResult,
      examResult,
      introducedResult,
    ]) {
      if (result.error) throw toAppError(result.error)
    }

    const units = unitsResult.data ?? []
    const accessibleUnitIds = new Set(
      units
        .filter((unit) => unit.is_free || hasActiveSubscription || isOwner)
        .map((unit) => unit.id),
    )

    const attempts = attemptsResult.data ?? []
    const gradedAttempts = attempts.filter((row) => row.is_correct !== null)
    const correct = gradedAttempts.filter((row) => row.is_correct === true).length
    const nowIso = new Date().toISOString()
    const dueCards = (cardsResult.data ?? []).filter((row) => row.due_at <= nowIso).length
    const newBudget = remainingNewCardBudget(introducedResult.count ?? 0)

    const recent = (progressResult.data ?? [])
      .filter((row) => accessibleUnitIds.has(row.unit_id))
      .slice(0, 4)
    const lastProgress = recent[0]
    const lastUnit = lastProgress
      ? (units.find((unit) => unit.id === lastProgress.unit_id) ?? null)
      : null

    const readingCompleted = (progressResult.data ?? []).filter(
      (row) => row.reading_completed_at && accessibleUnitIds.has(row.unit_id),
    ).length

    const nextUnit =
      units.find(
        (unit) =>
          accessibleUnitIds.has(unit.id) &&
          !progressResult.data?.some((p) => p.unit_id === unit.id),
      ) ?? null

    return actionSuccess({
      season,
      subscription,
      isOwner,
      recent: recent.slice(1).map((row) => ({
        unitId: row.unit_id,
        title: units.find((u) => u.id === row.unit_id)?.title_ar ?? row.unit_id,
        tab: row.last_tab,
        itemId: row.last_item_id,
        at: row.last_seen_at,
      })),
      continueLearning:
        lastUnit && lastProgress
          ? {
              unitId: lastUnit.id,
              unitTitle: lastUnit.title_ar,
              appNumber: lastUnit.app_number,
              tab: lastProgress.last_tab,
              itemId: lastProgress.last_item_id,
              lastSeenAt: lastProgress.last_seen_at,
            }
          : null,
      suggestedUnit: nextUnit
        ? { unitId: nextUnit.id, title: nextUnit.title_ar, appNumber: nextUnit.app_number }
        : null,
      metrics: {
        dueCards,
        newCardsBudget: newBudget,
        practiceAttempts: attempts.length,
        practiceAccuracy: practiceAccuracy(correct, gradedAttempts.length),
        readingCompletedUnits: readingCompleted,
        examAttempts: (examResult.data ?? []).length,
        examNeedsReview: (examResult.data ?? []).filter(
          (row) => row.self_assessment === 'needs_review',
        ).length,
      },
      accessibleUnitCount: accessibleUnitIds.size,
      totalUnitCount: units.length,
    })
  } catch (error) {
    return actionFailure(error)
  }
})
