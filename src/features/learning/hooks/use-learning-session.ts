import { useCallback, useEffect, useRef, useState } from 'react'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { readDraft, saveDraft } from '../logic/draft'
import type { SessionItemView, SessionMode, SessionPayload } from '../logic/session-view'
import {
  assessSessionAnswerFn,
  getOrStartSessionFn,
  getSessionFn,
  nextSessionItemFn,
  revealSessionAnswerFn,
  submitSessionAnswerFn,
  submitSessionExamAnswerFn,
} from '../server/session.fns'

export type RevealedAnswer = {
  attemptId: string
  modelAnswer: string | null
  methodologyTip: string | null
  selfCheckCriteria: string[]
  explanation: string | null
  selfAssessment: string | null
}

export type SessionInput = { answer: string; selected: string[] }

const EMPTY_INPUT: SessionInput = { answer: '', selected: [] }

function draftScope(payload: SessionPayload | null, mode: SessionMode): string {
  return `${mode}:${payload?.session.id ?? 'pending'}`
}

function failureReason(code: AppErrorCode): string {
  return appErrorMessage(code)
}

/**
 * جلسة تعلّم واحدة: الخادم يملك الترتيب والمحتوى، والمُتعلّم يرى سؤالاً واحداً.
 * المسودة local فقط (لا مفاتيح إجابة فيها)، والمفتاح نفسه يُعاد استعماله عند
 * إعادة الإرسال (idempotency).
 */
export function useLearningSession(args: {
  unitId: string
  mode: SessionMode
  sectionId?: string | null
}) {
  const { unitId, mode, sectionId = null } = args
  const [payload, setPayload] = useState<SessionPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null)
  const [input, setInput] = useState<SessionInput>(EMPTY_INPUT)
  const [revealed, setRevealed] = useState<RevealedAnswer | null>(null)
  const [submitted, setSubmitted] = useState<{
    itemId: string
    isCorrect: boolean | null
    correctChoiceIds: string[]
    modelAnswer: string | null
    selfCheckCriteria: string[]
    explanation: string | null
    attemptId: string
  } | null>(null)
  const idempotencyKey = useRef<string>(crypto.randomUUID())
  const payloadRef = useRef<SessionPayload | null>(payload)
  payloadRef.current = payload

  const start = useCallback(async () => {
    setLoading(true)
    setErrorCode(null)
    const response = await getOrStartSessionFn({ data: { unitId, mode, sectionId } })
    if (response.ok) {
      setPayload(response.data)
    } else {
      setErrorCode(response.code)
    }
    setLoading(false)
  }, [unitId, mode, sectionId])

  useEffect(() => {
    void start()
  }, [start])

  const item: SessionItemView | null = payload?.item ?? null

  // تحضير المدخلات لكل سؤال جديد من المسودة المحلية.
  useEffect(() => {
    if (!item) {
      setInput(EMPTY_INPUT)
      setRevealed(null)
      return
    }
    const draft = readDraft(draftScope(payload, mode), item.itemId)
    idempotencyKey.current = draft?.key ?? crypto.randomUUID()
    setInput(
      draft
        ? {
            answer: draft.answer,
            selected: draft.selected.filter((id) =>
              (item.practice?.choices ?? []).some((choice) => choice.id === id),
            ),
          }
        : EMPTY_INPUT,
    )
    setRevealed(null)
  }, [item, mode, payload])

  const remember = useCallback(
    (next: SessionInput) => {
      setInput(next)
      if (!item) return
      saveDraft(draftScope(payload, mode), item.itemId, {
        ...next,
        key: idempotencyKey.current,
        previous: null,
      })
    },
    [item, mode, payload],
  )

  const toggleChoice = useCallback(
    (choiceId: string) => {
      const multiple = item?.practice?.selectionMode === 'multiple'
      const selected = input.selected
      remember({
        answer: '',
        selected: multiple
          ? selected.includes(choiceId)
            ? selected.filter((id) => id !== choiceId)
            : [...selected, choiceId]
          : [choiceId],
      })
    },
    [input.selected, item?.practice?.selectionMode, remember],
  )

  const canSubmit =
    item === null
      ? false
      : item.itemType === 'practice' && item.practice?.selectionMode === 'open'
        ? input.answer.trim().length > 0
        : item.itemType === 'practice'
          ? input.selected.length > 0
          : true

  const submit = useCallback(async () => {
    if (!payload || !item || busy || (!canSubmit && item.itemType === 'practice')) return
    setBusy(true)
    setErrorCode(null)
    const response =
      item.itemType === 'exam_sub'
        ? await submitSessionExamAnswerFn({
            data: {
              sessionId: payload.session.id,
              itemId: item.itemId,
              studentAnswer: input.answer,
              confirmedOnPaper: true,
              idempotencyKey: idempotencyKey.current,
            },
          })
        : await submitSessionAnswerFn({
            data: {
              sessionId: payload.session.id,
              itemId: item.itemId,
              selectedChoiceIds: input.selected,
              studentAnswer: input.answer,
              idempotencyKey: idempotencyKey.current,
            },
          })

    if (!response.ok) {
      setErrorCode(response.code)
      setBusy(false)
      return
    }

    const result = response.data
    if (result.payload) setPayload(result.payload)
    if (item.itemType === 'practice') {
      setSubmitted({
        itemId: item.itemId,
        attemptId: result.attemptId,
        isCorrect: result.isCorrect,
        correctChoiceIds: result.correctChoiceIds,
        modelAnswer: result.modelAnswer,
        selfCheckCriteria: result.selfCheckCriteria,
        explanation: result.explanation,
      })
      setRevealed({
        attemptId: result.attemptId,
        modelAnswer: result.modelAnswer,
        methodologyTip: null,
        selfCheckCriteria: result.selfCheckCriteria,
        explanation: result.explanation,
        selfAssessment: null,
      })
    } else {
      setSubmitted({
        itemId: item.itemId,
        attemptId: result.attemptId,
        isCorrect: null,
        correctChoiceIds: [],
        modelAnswer: null,
        selfCheckCriteria: [],
        explanation: null,
      })
    }
    saveDraft(draftScope(payload, mode), item.itemId, null)
    setBusy(false)
  }, [busy, canSubmit, input, item, mode, payload])

  const refresh = useCallback(async () => {
    const current = payloadRef.current
    if (!current) return
    const response = await getSessionFn({ data: { sessionId: current.session.id } })
    if (response.ok) setPayload(response.data)
  }, [])

  const reveal = useCallback(async () => {
    const attemptId = submitted?.attemptId ?? item?.feedback?.attemptId
    if (!attemptId || busy) return
    setBusy(true)
    setErrorCode(null)
    const response = await revealSessionAnswerFn({ data: { attemptId } })
    if (!response.ok) {
      setErrorCode(response.code)
    } else {
      setRevealed({
        attemptId: response.data.attemptId,
        modelAnswer: response.data.modelAnswer,
        methodologyTip: response.data.methodologyTip,
        selfCheckCriteria: response.data.selfCheckCriteria,
        explanation: response.data.explanation,
        selfAssessment: response.data.selfAssessment,
      })
      await refresh()
    }
    setBusy(false)
  }, [busy, item?.feedback?.attemptId, refresh, submitted?.attemptId])

  const assess = useCallback(
    async (assessment: 'precise' | 'incomplete' | 'needs_review') => {
      const attemptId = submitted?.attemptId ?? item?.feedback?.attemptId
      if (!attemptId || busy) return
      setBusy(true)
      setErrorCode(null)
      const response = await assessSessionAnswerFn({ data: { attemptId, assessment } })
      if (!response.ok) {
        setErrorCode(response.code)
      } else {
        setPayload(response.data)
        setRevealed((current) => (current ? { ...current, selfAssessment: assessment } : current))
        await refresh()
      }
      setBusy(false)
    },
    [busy, item?.feedback?.attemptId, refresh, submitted?.attemptId],
  )

  const next = useCallback(
    async (outcome: 'skipped' | 'not_scored' = 'skipped') => {
      if (!payload || busy) return
      setBusy(true)
      setErrorCode(null)
      const response = await nextSessionItemFn({
        data: { sessionId: payload.session.id, outcome },
      })
      if (!response.ok) setErrorCode(response.code)
      else setPayload(response.data)
      setSubmitted(null)
      setRevealed(null)
      setBusy(false)
    },
    [busy, payload],
  )

  return {
    payload,
    item,
    loading,
    busy,
    errorCode,
    errorText: errorCode ? failureReason(errorCode) : null,
    input,
    remember,
    toggleChoice,
    canSubmit,
    submit,
    reveal,
    assess,
    next,
    restart: start,
    revealed,
    submitted,
    isExpired: errorCode === 'SESSION_EXPIRED',
    isContentGap: errorCode === 'CONTENT_GAP',
    isFinished: payload ? payload.session.status === 'completed' : false,
  }
}

export type LearningSession = ReturnType<typeof useLearningSession>
