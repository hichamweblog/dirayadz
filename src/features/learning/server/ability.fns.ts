import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { type AbilityProfile, abilityFromRaw, buildAbilityRawSignals } from '../logic/ability'
import { assertAccessible, loadUnitAccess, visibleStatuses } from './access'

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
 * - الفهم من تمارين الفهم (`kind = 'comprehension'`) المحكومة أو المقيّمة.
 * - الحفظ والاسترجاع من كامل بطاقات الوحدة وحالة FSRS الحقيقية لها.
 * - الإجابة المنهجية من فروع الامتحان المكتوبة والمؤكدة وحكم الطالب بعد الكشف.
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
      const statuses = visibleStatuses(access.isOwner)

      const [
        progress,
        sections,
        sectionDone,
        visibleCards,
        cardStates,
        compItems,
        practice,
        exam,
        lastLapse,
      ] = await Promise.all([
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
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('user_section_progress')
          .select('section_id')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId)
          .not('completed_at', 'is', null),
        context.supabase
          .from('flashcards')
          .select('id')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('user_card_states')
          .select('card_id, reps, stability, last_review_at')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('practice_items')
          .select('id')
          .eq('unit_id', data.unitId)
          .eq('kind', 'comprehension')
          .eq('is_deleted', false)
          .in('status', statuses),
        context.supabase
          .from('practice_attempts')
          .select('practice_item_id, is_correct, self_assessment')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('exam_attempts')
          .select(
            'student_answer, confirmed_on_paper, attempted_at, model_answer_revealed_at, self_assessment',
          )
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('fsrs_review_logs')
          .select('reviewed_at, flashcards!inner(unit_id)')
          .eq('user_id', userId)
          .eq('season_id', seasonId)
          .eq('rating', 'again')
          .eq('flashcards.unit_id', data.unitId)
          .order('reviewed_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      for (const result of [
        progress,
        sections,
        sectionDone,
        visibleCards,
        cardStates,
        compItems,
        practice,
        exam,
        lastLapse,
      ]) {
        if (result.error) throw toAppError(result.error)
      }

      const sectionsTotal = (sections.data ?? []).length
      const sectionsCompleted = (sectionDone.data ?? []).length

      const raw = buildAbilityRawSignals({
        lessonOpened: !!progress.data?.last_seen_at || !!progress.data?.reading_completed_at,
        lessonFinished: !!progress.data?.reading_completed_at,
        visibleCardIds: (visibleCards.data ?? []).map((row) => row.id),
        cardStates: cardStates.data ?? [],
        lastLapseAt: lastLapse.data?.reviewed_at ?? null,
        comprehensionItemIds: (compItems.data ?? []).map((row) => row.id),
        practiceAttempts: practice.data ?? [],
        examAttempts: exam.data ?? [],
      })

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
          examAttempts: raw.answeredAttempts,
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
