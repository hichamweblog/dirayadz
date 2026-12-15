import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { practiceAccuracy } from '#/features/access/logic/entitlement'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import type { SourceTextView } from '../logic/book-parser'
import { assertAccessible, isOwnerAccount, loadUnitAccess, visibleStatuses } from './access'
import { activityPosition } from './progress.fns'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })
const submitSchema = z.object({
  practiceId: z.string().min(2).max(32),
  choiceIds: z.array(z.string().min(1).max(8)).max(6).default([]),
  studentAnswer: z.string().max(4000).default(''),
  idempotencyKey: z.string().uuid(),
})
const assessmentSchema = z.object({
  attemptId: z.string().uuid(),
  assessment: z.enum(['precise', 'incomplete', 'needs_review']),
})

export type PracticeSelectionMode = 'single' | 'multiple' | 'open'

export type PracticeItemView = {
  source?: string | null
  draft?: boolean
  id: string
  kind: 'practice' | 'comprehension' | 'drill'
  skill: string | null
  prompt: string
  sourceText: SourceTextView | null
  difficulty: number
  selectionMode: PracticeSelectionMode
  choices: { id: string; body: string }[]
}

/**
 * @deprecated يُرجع قائمة تمارين الوحدة كاملة. واجهة المتعلّم لم تعد تستعمله
 * (الجلسات في session.fns.ts)، وأُبقي للاطلاع الإداري حتى قرار الحذف في التدقيق.
 */
export const getUnitPracticeFn = createServerFn({ method: 'GET' })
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

      const [position, items, attempts] = await Promise.all([
        activityPosition(context, access.season.id, data.unitId, 'practice'),
        context.supabase
          .from('practice_items')
          .select(
            'id, kind, skill, prompt, text_id, difficulty, selection_mode, position,status,source',
          )
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', visibleStatuses(access.isOwner))
          .order('position', { ascending: true }),
        context.supabase
          .from('practice_attempts')
          .select('practice_item_id, is_correct')
          .eq('user_id', context.userId)
          .eq('season_id', access.season.id)
          .eq('unit_id', data.unitId)
          .not('is_correct', 'is', null),
      ])

      for (const result of [items, attempts]) {
        if (result.error) throw toAppError(result.error)
      }

      const practiceIds = (items.data ?? []).map((item) => item.id)
      const textIds = [
        ...new Set(
          (items.data ?? [])
            .map((item) => item.text_id)
            .filter((textId): textId is string => Boolean(textId)),
        ),
      ]

      const [choices, texts] = await Promise.all([
        practiceIds.length
          ? context.supabase
              .from('practice_choices')
              .select('practice_id, choice_id, body, position')
              .in('practice_id', practiceIds)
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

      if (choices.error) throw toAppError(choices.error)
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

      const choicesByItem = new Map<string, { id: string; body: string }[]>()
      for (const choice of choices.data ?? []) {
        const list = choicesByItem.get(choice.practice_id) ?? []
        list.push({ id: choice.choice_id, body: choice.body })
        choicesByItem.set(choice.practice_id, list)
      }

      const attempted = (attempts.data ?? []).length
      const correct = (attempts.data ?? []).filter((row) => row.is_correct === true).length

      return actionSuccess({
        accessible: true as const,
        unitId: access.unit.id,
        unitTitle: access.unit.title_ar,
        ...position,
        items: (items.data ?? []).map<PracticeItemView>((item) => ({
          source: item.source,
          draft: item.status === 'draft' || access.unit.status === 'draft',
          id: item.id,
          kind: item.kind,
          skill: item.skill,
          prompt: item.prompt,
          sourceText: item.text_id ? (textById.get(item.text_id) ?? null) : null,
          difficulty: item.difficulty,
          selectionMode:
            item.selection_mode === 'multiple' || item.selection_mode === 'open'
              ? item.selection_mode
              : 'single',
          choices: choicesByItem.get(item.id) ?? [],
        })),
        stats: { attempts: attempted, correct, accuracy: practiceAccuracy(correct, attempted) },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export type PracticeAssessment = 'precise' | 'incomplete' | 'needs_review'

export type SubmitPracticeResult = {
  attemptId: string
  isCorrect: boolean | null
  correctChoiceIds: string[]
  explanation: string
  modelAnswer: string | null
  selfCheckCriteria: string[]
  selectedChoiceIds: string[]
  studentAnswer: string | null
  selfAssessment: PracticeAssessment | null
  alreadySubmitted: boolean
  relatedPracticeId: string | null
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []
}

export const submitPracticeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => submitSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: result, error } = await context.supabase.rpc('submit_practice_attempt', {
        p_practice_id: data.practiceId,
        p_choice_ids: data.choiceIds,
        p_student_answer: data.studentAnswer,
        p_idempotency_key: data.idempotencyKey,
      })

      if (error) throw toAppError(error)
      if (!result || typeof result !== 'object') throw toAppError('UNKNOWN')

      const payload = result as Record<string, unknown>
      const correctChoiceIds = stringArray(payload.correct_choice_ids)
      const selectedChoiceIds = stringArray(payload.selected_choice_ids)
      const selfAssessment =
        payload.self_assessment === 'precise' ||
        payload.self_assessment === 'incomplete' ||
        payload.self_assessment === 'needs_review'
          ? payload.self_assessment
          : null
      const isCorrect = typeof payload.is_correct === 'boolean' ? payload.is_correct : null

      let relatedPracticeId: string | null = null
      if (isCorrect === false) {
        const [{ data: item }, isOwner] = await Promise.all([
          context.supabase
            .from('practice_items')
            .select('primary_node_id, id,unit_id')
            .eq('id', data.practiceId)
            .maybeSingle(),
          isOwnerAccount(context.supabase, context.userId),
        ])

        if (item?.primary_node_id) {
          const { data: node } = await context.supabase
            .from('knowledge_nodes')
            .select('id')
            .eq('unit_id', item.unit_id)
            .eq('id', item.primary_node_id)
            .eq('is_deleted', false)
            .maybeSingle()
          if (node) {
            const { data: related } = await context.supabase
              .from('practice_items')
              .select('id')
              .eq('unit_id', item.unit_id)
              .eq('primary_node_id', item.primary_node_id)
              .neq('id', item.id)
              .eq('is_deleted', false)
              .in('status', visibleStatuses(isOwner))
              .limit(1)

            relatedPracticeId = related?.[0]?.id ?? null
          }
        }
      }

      return actionSuccess<SubmitPracticeResult>({
        attemptId: typeof payload.attempt_id === 'string' ? payload.attempt_id : '',
        isCorrect,
        correctChoiceIds,
        explanation: typeof payload.explanation === 'string' ? payload.explanation : '',
        modelAnswer: typeof payload.model_answer === 'string' ? payload.model_answer : null,
        selfCheckCriteria: stringArray(payload.self_check_criteria),
        selectedChoiceIds,
        studentAnswer: typeof payload.student_answer === 'string' ? payload.student_answer : null,
        selfAssessment,
        alreadySubmitted: payload.already_submitted === true,
        relatedPracticeId,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const assessPracticeAttemptFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => assessmentSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { error } = await context.supabase.rpc('assess_practice_attempt', {
        p_attempt_id: data.attemptId,
        p_assessment: data.assessment,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
