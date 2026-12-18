import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { algiersDayKey } from '#/lib/dates'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { isLessonComplete } from '../logic/pillar-progress'
import { buildStageEntries, type LearningStage, type StageEntry } from '../logic/stages'
import { assertAccessible, loadUnitAccess, visibleStatuses } from './access'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

/**
 * حالة المراحل الخمس من إشارات سلوكية فعلية فقط: قراءة، قسم مكتمل، بطاقات
 * مستحقة/مراجَعَة، إجابات تدريب، فروع امتحان. لا يُشتق أي رقم من تقدير ذاتي.
 */
export const getUnitStagesFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => unitInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)
      if (!access.accessible || !access.season) {
        return actionSuccess({ accessible: false as const, entries: [] as StageEntry[] })
      }
      assertAccessible(access)
      const seasonId = access.season.id
      const nowIso = new Date().toISOString()
      const statuses = visibleStatuses(access.isOwner)

      const [
        unit,
        allSections,
        sections,
        cards,
        practice,
        exam,
        flashcardPool,
        practicePool,
        examPool,
      ] = await Promise.all([
        context.supabase
          .from('user_unit_progress')
          .select('reading_completed_at, last_item_id')
          .eq('user_id', context.userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .maybeSingle(),
        context.supabase
          .from('unit_sections')
          .select('id', { count: 'exact', head: true })
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('user_section_progress')
          .select('section_id, completed_at')
          .eq('user_id', context.userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .not('completed_at', 'is', null),
        context.supabase
          .from('user_card_states')
          .select('card_id, due_at, last_review_at, introduced_on')
          .eq('user_id', context.userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('practice_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('exam_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .eq('confirmed_on_paper', true),
        context.supabase
          .from('flashcards')
          .select('id', { count: 'exact', head: true })
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('practice_items')
          .select('id', { count: 'exact', head: true })
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('exam_questions')
          .select('id', { count: 'exact', head: true })
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
      ])

      for (const result of [
        unit,
        allSections,
        sections,
        cards,
        practice,
        exam,
        flashcardPool,
        practicePool,
        examPool,
      ]) {
        if (result.error) throw toAppError(result.error)
      }

      const reviewedCards = (cards.data ?? []).filter((row) => row.last_review_at !== null)
      const dueNow = (cards.data ?? []).filter((row) => row.due_at !== null && row.due_at <= nowIso)
      const memorizedToday = (cards.data ?? []).filter(
        (row) => row.introduced_on === algiersDayKey(),
      )
      const sectionsTotal = allSections.count ?? 0
      const sectionsDone = (sections.data ?? []).length
      const readingDone = isLessonComplete({
        sectionsTotal,
        sectionsCompleted: sectionsDone,
        readingDone: Boolean(unit.data?.reading_completed_at),
      })

      const gapStages: LearningStage[] = []
      if (sectionsTotal === 0) gapStages.push('understand')
      if ((flashcardPool.count ?? 0) === 0) gapStages.push('memorize', 'recall')
      if ((practicePool.count ?? 0) === 0) gapStages.push('answer')
      if ((examPool.count ?? 0) === 0) gapStages.push('master')

      const entries = buildStageEntries({
        readingDone,
        memorizationDone: reviewedCards.length > 0,
        recallDue: dueNow.length > 0,
        practiceAnswered: practice.count ?? 0,
        examAnswered: exam.count ?? 0,
        sectionCount: sectionsTotal,
        sectionsCompleted: sectionsDone,
        gapStages,
        currentStage: stageFromProgress(
          readingDone,
          reviewedCards.length,
          practice.count ?? 0,
          exam.count ?? 0,
        ),
      })

      return actionSuccess({
        accessible: true as const,
        entries,
        counts: {
          sectionsCompleted: sectionsDone,
          cardsReviewed: reviewedCards.length,
          cardsDue: dueNow.length,
          cardsIntroducedToday: memorizedToday.length,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

/** المرحلة التالية منطقياً: لا تُقفل مرحلة بسبب عدم إنجاز السابقة. */
function stageFromProgress(
  readingDone: boolean,
  reviewedCards: number,
  practiceAnswered: number,
  examAnswered: number,
): LearningStage {
  if (!readingDone) return 'understand'
  if (reviewedCards === 0) return 'memorize'
  if (practiceAnswered === 0) return 'answer'
  if (examAnswered === 0) return 'master'
  return 'recall'
}
