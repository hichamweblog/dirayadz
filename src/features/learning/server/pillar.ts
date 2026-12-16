import type { SupabaseClient } from '@supabase/supabase-js'
import { toAppError } from '#/lib/errors'
import type { Database } from '#/lib/supabase/database.types'
import {
  computeUnitPillarProgress,
  findNextRecommendedUnit,
  type UnitPillarProgress,
} from '../logic/pillar-progress'

export type NextUnitSummary = {
  id: string
  titleAr: string
  hasAccess: boolean
}

export type UnitHeaderSummary = {
  pillarProgress: UnitPillarProgress
  nextUnit: NextUnitSummary | null
}

/**
 * محمّل خادم موحّد لحالة الركائز الأربع + الوحدة الموالية في شريط الوحدة العلوي.
 */
export async function loadUnitHeaderSummary(args: {
  supabase: SupabaseClient<Database>
  userId: string
  seasonId: string
  unitId: string
  isOwner: boolean
  statuses: readonly ('draft' | 'in_review' | 'published' | 'archived')[]
}): Promise<UnitHeaderSummary> {
  const { supabase, userId, seasonId, unitId, isOwner, statuses } = args
  const nowIso = new Date().toISOString()

  const [
    allUnitsRes,
    subRes,
    sectionsRes,
    sectionDoneRes,
    unitProgressRes,
    flashcardsRes,
    cardStatesRes,
    practiceItemsRes,
    practiceAttemptsRes,
    examQuestionsRes,
    examSubRes,
    examAttemptsRes,
  ] = await Promise.all([
    supabase
      .from('units')
      .select('id, title_ar, position, is_free, status')
      .eq('is_deleted', false)
      .in('status', statuses)
      .order('position', { ascending: true }),
    isOwner
      ? Promise.resolve({ data: { id: 'owner' }, error: null })
      : supabase
          .from('subscriptions')
          .select('id')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('is_active', true)
          .gt('ends_at', nowIso)
          .limit(1)
          .maybeSingle(),
    supabase
      .from('unit_sections')
      .select('id', { count: 'exact', head: true })
      .eq('unit_id', unitId)
      .eq('is_deleted', false)
      .in('status', statuses),
    supabase
      .from('user_section_progress')
      .select('section_id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('unit_id', unitId),
    supabase
      .from('user_unit_progress')
      .select('reading_completed_at, last_tab')
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('unit_id', unitId)
      .maybeSingle(),
    supabase
      .from('flashcards')
      .select('id', { count: 'exact', head: true })
      .eq('unit_id', unitId)
      .eq('is_deleted', false)
      .in('status', statuses),
    supabase
      .from('user_card_states')
      .select('card_id, due_at')
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('unit_id', unitId),
    supabase
      .from('practice_items')
      .select('id', { count: 'exact', head: true })
      .eq('unit_id', unitId)
      .eq('kind', 'practice')
      .eq('is_deleted', false)
      .in('status', statuses),
    supabase
      .from('practice_attempts')
      .select('practice_item_id, is_correct, created_at')
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('unit_id', unitId)
      .order('created_at', { ascending: false }),
    supabase
      .from('exam_questions')
      .select('id')
      .eq('unit_id', unitId)
      .eq('is_deleted', false)
      .in('status', statuses),
    supabase.from('exam_sub_questions').select('id, question_id').eq('is_deleted', false),
    supabase
      .from('exam_attempts')
      .select('sub_question_id, self_assessment, confirmed_on_paper, attempted_at')
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .eq('unit_id', unitId)
      .eq('confirmed_on_paper', true)
      .order('attempted_at', { ascending: false }),
  ])

  for (const res of [
    allUnitsRes,
    subRes,
    sectionsRes,
    sectionDoneRes,
    unitProgressRes,
    flashcardsRes,
    cardStatesRes,
    practiceItemsRes,
    practiceAttemptsRes,
    examQuestionsRes,
    examSubRes,
    examAttemptsRes,
  ]) {
    if (res.error) throw toAppError(res.error)
  }

  const latestPractice = new Map<string, boolean | null>()
  for (const row of practiceAttemptsRes.data ?? []) {
    if (!latestPractice.has(row.practice_item_id)) {
      latestPractice.set(row.practice_item_id, row.is_correct)
    }
  }
  const practiceAttemptedUnique = latestPractice.size
  const practiceCorrectUnique = Array.from(latestPractice.values()).filter((v) => v === true).length

  const questionBySub = new Map<string, string>()
  const validQuestionIds = new Set((examQuestionsRes.data ?? []).map((q) => q.id))
  for (const sq of examSubRes.data ?? []) {
    if (validQuestionIds.has(sq.question_id)) {
      questionBySub.set(sq.id, sq.question_id)
    }
  }

  const latestExamByQuestion = new Map<string, string | null>()
  for (const row of examAttemptsRes.data ?? []) {
    const qId = questionBySub.get(row.sub_question_id) ?? row.sub_question_id
    if (!latestExamByQuestion.has(qId)) {
      latestExamByQuestion.set(qId, row.self_assessment)
    }
  }

  const cardsStates = cardStatesRes.data ?? []
  const flashcardsReviewed = cardsStates.length
  const flashcardsDue = cardsStates.filter((c) => c.due_at <= nowIso).length

  const pillarProgress = computeUnitPillarProgress({
    sectionsTotal: sectionsRes.count ?? 0,
    sectionsCompleted: sectionDoneRes.count ?? 0,
    readingDone: Boolean(unitProgressRes.data?.reading_completed_at),
    flashcardsTotal: flashcardsRes.count ?? 0,
    flashcardsReviewed,
    flashcardsDue,
    practiceTotal: practiceItemsRes.count ?? 0,
    practiceAttemptedUnique,
    practiceCorrectUnique,
    examTotal: (examQuestionsRes.data ?? []).length,
    examAttemptedUnique: latestExamByQuestion.size,
    examPreciseUnique: Array.from(latestExamByQuestion.values()).filter((a) => a === 'precise')
      .length,
    lastReviewVisited: unitProgressRes.data?.last_tab === 'review',
  })

  const hasSub = isOwner || Boolean(subRes.data)
  const sequence = (allUnitsRes.data ?? []).map((u) => ({
    id: u.id,
    titleAr: u.title_ar,
    position: u.position,
    hasAccess: Boolean(u.is_free) || hasSub,
  }))
  const next = findNextRecommendedUnit(sequence, unitId)

  return {
    pillarProgress,
    nextUnit: next ? { id: next.id, titleAr: next.titleAr, hasAccess: next.hasAccess } : null,
  }
}
