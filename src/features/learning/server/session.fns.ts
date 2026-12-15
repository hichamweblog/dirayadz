import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { algiersDayKey } from '#/lib/dates'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import {
  parseSessionPayload,
  parseSubmitResult,
  type SessionPayload,
  type SubmitSessionResult,
} from '../logic/session-view'
import { assertAccessible, loadUnitAccess } from './access'

const shellSchema = z.object({
  unitId: z.string().min(2).max(16),
  mode: z.enum(['understanding', 'practice', 'exam']),
})
const startSchema = z.object({
  unitId: z.string().min(2).max(16),
  mode: z.enum(['understanding', 'practice', 'exam']),
  stage: z.enum(['understand', 'memorize', 'recall', 'answer', 'master']).nullish(),
  sectionId: z.string().max(48).nullish(),
})

const sessionIdSchema = z.object({ sessionId: z.string().uuid() })
const advanceSchema = sessionIdSchema.extend({
  outcome: z.enum(['skipped', 'not_scored', 'pending']).default('skipped'),
})
const closeSchema = sessionIdSchema.extend({
  status: z.enum(['abandoned', 'completed']).default('abandoned'),
})
const submitPracticeSchema = z.object({
  sessionId: z.string().uuid(),
  itemId: z.string().min(2).max(64),
  selectedChoiceIds: z.array(z.string().min(1).max(8)).max(8).default([]),
  studentAnswer: z.string().max(4000).default(''),
  idempotencyKey: z.string().uuid(),
})
const submitExamSchema = z.object({
  sessionId: z.string().uuid(),
  itemId: z.string().min(2).max(64),
  studentAnswer: z.string().max(4000).default(''),
  confirmedOnPaper: z.literal(true),
  idempotencyKey: z.string().uuid(),
})
const attemptSchema = z.object({ attemptId: z.string().uuid() })
const assessSchema = attemptSchema.extend({
  assessment: z.enum(['precise', 'incomplete', 'needs_review']),
})

export type SessionResult = SessionPayload
export type SubmitSessionPayload = SubmitSessionResult

type RpcResult = { data: unknown; error: { message: string } | null }

function payloadOrThrow(result: RpcResult): SessionPayload {
  if (result.error) throw toAppError(result.error)
  return parseSessionPayload(result.data)
}

/**
 * جلسة واحدة لكل (وحدة، نمط، مرحلة): إن وُجدت جلسة نشطة استُؤنفت بلا إنشاء
 * جلسة موازية. الخادم يختار العناصر وجمّد ترتيبها.
 */
export const getOrStartSessionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => startSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const payload = payloadOrThrow(
        await context.supabase.rpc('start_learning_session', {
          p_unit_id: data.unitId,
          p_mode: data.mode,
          p_stage: data.stage ?? null,
          p_section_id: data.sectionId ?? null,
        }),
      )
      return actionSuccess(payload)
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getSessionFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => sessionIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      return actionSuccess(
        payloadOrThrow(
          await context.supabase.rpc('session_payload', { p_session_id: data.sessionId }),
        ),
      )
    } catch (error) {
      return actionFailure(error)
    }
  })

/** السؤال التالي (أو إنهاء الجلسة عند بلوغ آخر عنصر). */
export const nextSessionItemFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => advanceSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      return actionSuccess(
        payloadOrThrow(
          await context.supabase.rpc('advance_learning_session', {
            p_session_id: data.sessionId,
            p_outcome: data.outcome,
          }),
        ),
      )
    } catch (error) {
      return actionFailure(error)
    }
  })

export const closeSessionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => closeSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      return actionSuccess(
        payloadOrThrow(
          await context.supabase.rpc('close_learning_session', {
            p_session_id: data.sessionId,
            p_status: data.status,
          }),
        ),
      )
    } catch (error) {
      return actionFailure(error)
    }
  })

/** إرسال إجابة تدريب: التصحيح في الخادم، والجلسة تتقدم في نفس العملية. */
export const submitSessionAnswerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => submitPracticeSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: raw, error } = await context.supabase.rpc('submit_session_practice_answer', {
        p_session_id: data.sessionId,
        p_item_id: data.itemId,
        p_selected_choice_ids: data.selectedChoiceIds,
        p_student_answer: data.studentAnswer,
        p_idempotency_key: data.idempotencyKey,
      })
      if (error) throw toAppError(error)
      return actionSuccess(parseSubmitResult(raw))
    } catch (error) {
      return actionFailure(error)
    }
  })

/** فرع امتحان: لا يُسجَّل قبل تأكيد الكتابة على ورقة الإجابة. */
export const submitSessionExamAnswerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => submitExamSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: raw, error } = await context.supabase.rpc('submit_session_exam_attempt', {
        p_session_id: data.sessionId,
        p_item_id: data.itemId,
        p_student_answer: data.studentAnswer,
        p_confirmed_on_paper: data.confirmedOnPaper,
        p_idempotency_key: data.idempotencyKey,
      })
      if (error) throw toAppError(error)
      return actionSuccess(parseSubmitResult(raw))
    } catch (error) {
      return actionFailure(error)
    }
  })

/** كشف النموذج بعد الإرسال فقط (SEC-04). */
export const revealSessionAnswerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => attemptSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: raw, error } = await context.supabase.rpc('reveal_session_answer', {
        p_attempt_id: data.attemptId,
      })
      if (error) throw toAppError(error)
      const payload = raw as Record<string, unknown>
      return actionSuccess({
        attemptId: typeof payload.attempt_id === 'string' ? payload.attempt_id : data.attemptId,
        itemType: payload.item_type === 'exam_sub' ? ('exam_sub' as const) : ('practice' as const),
        studentAnswer: typeof payload.student_answer === 'string' ? payload.student_answer : null,
        modelAnswer: typeof payload.model_answer === 'string' ? payload.model_answer : null,
        methodologyTip:
          typeof payload.methodology_tip === 'string' ? payload.methodology_tip : null,
        selfCheckCriteria: Array.isArray(payload.self_check_criteria)
          ? (payload.self_check_criteria as unknown[]).filter(
              (item): item is string => typeof item === 'string',
            )
          : [],
        explanation: typeof payload.explanation === 'string' ? payload.explanation : null,
        selfAssessment:
          typeof payload.self_assessment === 'string' ? payload.self_assessment : null,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

/** التقييم الذاتي بعد الكشف: يحدّث المحاولة ونتيجة عنصر الجلسة. */
export const assessSessionAnswerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => assessSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      return actionSuccess(
        payloadOrThrow(
          await context.supabase.rpc('assess_session_answer', {
            p_attempt_id: data.attemptId,
            p_assessment: data.assessment,
          }),
        ),
      )
    } catch (error) {
      return actionFailure(error)
    }
  })

/**
 * قشرة تبويب الجلسة: تحقق الوصول + عدّادات حقيقية للمراحل، بلا قوائم أسئلة
 * (لم يعد المتعلّم يختار من بنك؛ الخادم يبني الجلسة).
 */
export const getSessionShellFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => shellSchema.parse(input))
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

      const [practice, exam, cards] = await Promise.all([
        context.supabase
          .from('practice_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId),
        context.supabase
          .from('exam_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId)
          .eq('confirmed_on_paper', true),
        context.supabase
          .from('user_card_states')
          .select('card_id', { count: 'exact', head: true })
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId)
          .eq('introduced_on', algiersDayKey()),
      ])
      for (const result of [practice, exam, cards]) {
        if (result.error) throw toAppError(result.error)
      }

      return actionSuccess({
        accessible: true as const,
        unitId: data.unitId,
        unitTitle: access.unit.title_ar,
        mode: data.mode,
        counts: {
          practiceAttempts: practice.count ?? 0,
          examConfirmed: exam.count ?? 0,
          cardsIntroducedToday: cards.count ?? 0,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
