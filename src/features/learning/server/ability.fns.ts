import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import {
  type AbilityProfile,
  type AbilityRawSignals,
  abilityFromRaw,
  MASTERY_MIN_STABILITY_DAYS,
} from '../logic/ability'
import { assertAccessible, loadUnitAccess } from './access'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

export type UnitAbilityResult = {
  accessible: boolean
  profile: AbilityProfile | null
  /** counts معروضة كما هي: لا تُجمع في نسبة واحدة. */
  counts: {
    totalCards: number
    reviewedCards: number
    stableCards: number
    understandingAttempts: number
    examAttempts: number
    sectionsTotal: number
    sectionsCompleted: number
  }
}

/**
 * ملف القدرة على مستوى الوحدة. كل بُعد يُبنى من إشارة سلوكية واحدة واضحة
 * المصدر، ولا يُختَرع رقم عند غياب البيانات:
 * - القراءة من علامة القراءة على الخادم.
 * - الفهم من أسئلة الاختيار المحكومة (`is_correct`).
 * - الحفظ والاسترجاع من حالة FSRS الحقيقية للبطاقات.
 * - الإجابة المنهجية من فروع الامتحان المكتوبة وحكم الطالب بعد الكشف.
 */
export const getUnitAbilityFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => unitInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)
      if (!access.accessible || !access.season) {
        return actionSuccess<UnitAbilityResult>({
          accessible: false,
          profile: null,
          counts: EMPTY_COUNTS,
        })
      }
      assertAccessible(access)
      const seasonId = access.season.id
      const userId = context.userId

      const [progress, sections, sectionDone, cards, practice, exam] = await Promise.all([
        context.supabase
          .from('user_unit_progress')
          .select('reading_completed_at, last_seen_at')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .maybeSingle(),
        context.supabase
          .from('unit_sections')
          .select('id')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false),
        context.supabase
          .from('user_section_progress')
          .select('section_id')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .not('completed_at', 'is', null),
        context.supabase
          .from('user_card_states')
          .select('reps, lapses, stability, last_review_at')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('practice_attempts')
          .select('is_correct, selected_choice_ids, created_at')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .not('is_correct', 'is', null),
        context.supabase
          .from('exam_attempts')
          .select(
            'sub_question_id, student_answer, attempted_at, model_answer_revealed_at, self_assessment',
          )
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
      ])

      for (const result of [progress, sections, sectionDone, cards, practice, exam]) {
        if (result.error) throw toAppError(result.error)
      }

      const cardRows = cards.data ?? []
      const gradedPractice = (practice.data ?? []).filter((row) => row.selected_choice_ids !== null)
      const writtenExam = (exam.data ?? []).filter((row) => !!row.student_answer)
      const accurateExam = writtenExam.filter((row) => row.self_assessment === 'precise')
      const lateExam = writtenExam.filter(
        (row) =>
          row.model_answer_revealed_at !== null &&
          row.attempted_at !== null &&
          row.model_answer_revealed_at < row.attempted_at,
      )
      const lastPreciseAt =
        accurateExam
          .map((row) => row.attempted_at ?? '')
          .sort()
          .at(-1) ?? ''
      const failedAfterSuccess =
        accurateExam.length > 0 &&
        writtenExam.some(
          (row) =>
            row.self_assessment !== null &&
            row.self_assessment !== 'precise' &&
            (row.attempted_at ?? '') > lastPreciseAt,
        )

      const sectionsTotal = (sections.data ?? []).length
      const sectionsCompleted = (sectionDone.data ?? []).length

      const raw: AbilityRawSignals = {
        lessonOpened: !!progress.data?.last_seen_at || !!progress.data?.reading_completed_at,
        lessonFinished: !!progress.data?.reading_completed_at,
        understandingCorrect: gradedPractice.filter((row) => row.is_correct === true).length,
        understandingAttempts: gradedPractice.length,
        reviewedCards: cardRows.filter((row) => row.last_review_at !== null).length,
        totalCards: cardRows.length,
        stableCards: cardRows.filter((row) => (row.stability ?? 0) >= MASTERY_MIN_STABILITY_DAYS)
          .length,
        fsrsReviews: cardRows.reduce((sum, row) => sum + (row.reps ?? 0), 0),
        maxStabilityDays: cardRows.reduce((max, row) => Math.max(max, row.stability ?? 0), 0),
        lastLapseAt: null,
        answeredCorrect: accurateExam.length,
        answeredAttempts: writtenExam.length,
        independentCorrect: accurateExam.filter((row) => row.model_answer_revealed_at === null)
          .length,
        failedAfterSuccess,
        revealedWithoutAttempt: lateExam.length > 0,
      }

      return actionSuccess<UnitAbilityResult>({
        accessible: true,
        profile: abilityFromRaw(raw, {
          sectionCompleted: sectionsTotal > 0 && sectionsCompleted >= sectionsTotal,
          now: new Date().toISOString(),
        }),
        counts: {
          totalCards: raw.totalCards,
          reviewedCards: raw.reviewedCards,
          stableCards: raw.stableCards,
          understandingAttempts: raw.understandingAttempts,
          examAttempts: writtenExam.length,
          sectionsTotal,
          sectionsCompleted,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

const EMPTY_COUNTS: UnitAbilityResult['counts'] = {
  totalCards: 0,
  reviewedCards: 0,
  stableCards: 0,
  understandingAttempts: 0,
  examAttempts: 0,
  sectionsTotal: 0,
  sectionsCompleted: 0,
}
