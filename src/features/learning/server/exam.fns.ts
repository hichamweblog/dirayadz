import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import type { SourceTextView } from '../logic/book-parser'
import { assertAccessible, loadUnitAccess, visibleStatuses } from './access'
import { activityPosition } from './progress.fns'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })
const attemptSchema = z
  .object({
    subQuestionId: z.string().min(2).max(64),
    studentAnswer: z.string().max(4000).optional().default(''),
    idempotencyKey: z.string().uuid(),
    confirmedOnPaper: z.boolean().optional(),
  })
  .refine((a) => a.studentAnswer.trim().length > 0 || a.confirmedOnPaper === true)
const attemptBatchSchema = z.object({
  attempts: z.array(attemptSchema).min(1).max(50),
})

const selfAssessmentSchema = z.enum(['precise', 'incomplete', 'needs_review'])

export type ExamSubQuestionView = {
  id: string
  label: string | null
  prompt: string
  commandVerb: string | null
}
export type ExamQuestionView = {
  source?: string | null
  draft?: boolean
  id: string
  kind: 'bac' | 'suggested' | 'extraction'
  year: number | null
  topic: string | null
  passage: string | null
  sourceText: SourceTextView | null
  prompt: string
  subQuestions: ExamSubQuestionView[]
}
export type ExamAttemptView = {
  attemptId: string
  subQuestionId: string
  revealed: boolean
  selfAssessment: 'precise' | 'incomplete' | 'needs_review' | null
  studentAnswer: string | null
}

/**
 * @deprecated قائمة أسئلة الامتحان كاملة؛ مسار المتعلّم صار جلسات الامتحان في
 * session.fns.ts. يُراجَع حذفه في تدقيق الإطلاق (المرحلة 4).
 */
export const getUnitExamFn = createServerFn({ method: 'GET' })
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

      const [position, questions, attempts] = await Promise.all([
        activityPosition(context, access.season.id, data.unitId, 'exam'),
        context.supabase
          .from('exam_questions')
          .select('id, kind, year, topic, passage, prompt, text_id, position,status,source')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', visibleStatuses(access.isOwner))
          .order('position', { ascending: true }),
        context.supabase
          .from('exam_attempts')
          .select(
            'id, sub_question_id, model_answer_revealed_at, self_assessment, student_answer, attempted_at',
          )
          .eq('season_id', access.season.id)
          .eq('user_id', context.userId)
          .eq('unit_id', data.unitId)
          .order('attempted_at', { ascending: false }),
      ])

      for (const result of [questions, attempts]) {
        if (result.error) throw toAppError(result.error)
      }

      const questionIds = (questions.data ?? []).map((question) => question.id)
      const textIds = [
        ...new Set(
          (questions.data ?? [])
            .map((question) => question.text_id)
            .filter((textId): textId is string => Boolean(textId)),
        ),
      ]

      const [subQuestions, texts] = await Promise.all([
        questionIds.length
          ? context.supabase
              .from('exam_sub_questions')
              .select('id, question_id, label, prompt, command_verb, position')
              .in('question_id', questionIds)
              .eq('is_deleted', false)
              .order('position', { ascending: true })
          : { data: [], error: null },
        textIds.length
          ? context.supabase
              .from('religious_texts')
              .select('id, kind, body, reference, surah')
              .in('id', textIds)
              .eq('is_deleted', false)
          : { data: [], error: null },
      ])

      if (subQuestions.error) throw toAppError(subQuestions.error)
      if (texts.error) throw toAppError(texts.error)

      const textById = new Map<string, SourceTextView>(
        (texts.data ?? []).map((entry) => [
          entry.id,
          {
            kind: entry.kind,
            body: entry.body,
            reference: entry.reference,
            surah: entry.surah,
          },
        ]),
      )

      return actionSuccess({
        accessible: true as const,
        unitId: access.unit.id,
        unitTitle: access.unit.title_ar,
        ...position,
        questions: (questions.data ?? [])
          .map<ExamQuestionView>((question) => {
            const cleanPassage =
              question.passage && question.passage.trim() !== 'proposed_qa_bank'
                ? question.passage
                : null
            return {
              id: question.id,
              source: question.source,
              draft: question.status === 'draft' || access.unit.status === 'draft',
              kind: question.kind,
              year: question.year,
              topic: question.topic,
              passage: cleanPassage,
              sourceText: question.text_id ? (textById.get(question.text_id) ?? null) : null,
              prompt: question.prompt,
              subQuestions: (subQuestions.data ?? [])
                .filter((sub) => sub.question_id === question.id)
                .map<ExamSubQuestionView>((sub) => ({
                  id: sub.id,
                  label: sub.label,
                  prompt: sub.prompt,
                  commandVerb: sub.command_verb,
                })),
            }
          })
          .filter((q) => q.subQuestions.length > 0),
        attempts: (attempts.data ?? []).map<ExamAttemptView>((attempt) => ({
          attemptId: attempt.id,
          subQuestionId: attempt.sub_question_id,
          revealed: Boolean(attempt.model_answer_revealed_at),
          selfAssessment: attempt.self_assessment,
          studentAnswer: attempt.student_answer,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const recordExamAttemptBatchFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => attemptBatchSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const savedAttempts = await Promise.all(
        data.attempts.map(async (attempt) => {
          const { data: result, error } = await context.supabase.rpc('record_exam_attempt', {
            p_sub_question_id: attempt.subQuestionId,
            p_student_answer: attempt.studentAnswer,
            p_idempotency_key: attempt.idempotencyKey,
          })
          if (error) throw toAppError(error)

          const payload = result as Record<string, unknown> | null
          const attemptId =
            payload && typeof payload.attempt_id === 'string' ? payload.attempt_id : null
          if (!attemptId) throw toAppError('UNKNOWN')
          return {
            attemptId,
            subQuestionId: attempt.subQuestionId,
            studentAnswer: attempt.studentAnswer,
          }
        }),
      )
      return actionSuccess({ attempts: savedAttempts })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const revealExamAnswerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ attemptId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: result, error } = await context.supabase.rpc('reveal_exam_model_answer', {
        p_attempt_id: data.attemptId,
      })
      if (error) throw toAppError(error)

      const payload = result as Record<string, unknown> | null
      const rawCriteria = payload?.self_check_criteria
      const criteria = Array.isArray(rawCriteria)
        ? rawCriteria.filter((entry): entry is string => typeof entry === 'string')
        : []

      return actionSuccess({
        modelAnswer: typeof payload?.model_answer === 'string' ? payload.model_answer : '',
        methodologyTip:
          typeof payload?.methodology_tip === 'string' ? payload.methodology_tip : null,
        criteria,
        studentAnswer: typeof payload?.student_answer === 'string' ? payload.student_answer : '',
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const assessExamAttemptFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ attemptId: z.string().uuid(), assessment: selfAssessmentSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { error } = await context.supabase.rpc('assess_exam_attempt', {
        p_attempt_id: data.attemptId,
        p_assessment: data.assessment,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
