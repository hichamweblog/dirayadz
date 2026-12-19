import { useCallback, useEffect, useRef, useState } from 'react'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { readDraft, saveDraft } from '../logic/draft'
import { canSubmitPracticeInput, type PracticeAnswerSpec } from '../logic/interactive-practice'
import {
  EMPTY_SESSION_INPUT,
  inputAfterSessionItemChange,
  type SessionInput,
} from '../logic/session-input'
import { requestSessionStart } from '../logic/session-start'
import type { SessionItemView, SessionMode, SessionPayload } from '../logic/session-view'
import {
  assessSessionAnswerFn,
  getOrStartSessionFn,
  getSessionFn,
  nextSessionItemFn,
  type RevealedSubAnswer,
  revealSessionAnswerFn,
  submitSessionAnswerFn,
  submitSessionExamAnswerFn,
} from '../server/session.fns'

export type RevealedAnswer = {
  attemptId: string
  modelAnswer: string | null
  answerSpec: PracticeAnswerSpec | null
  methodologyTip: string | null
  selfCheckCriteria: string[]
  subAnswers: RevealedSubAnswer[]
  explanation: string | null
  selfAssessment: string | null
}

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
  autoStart?: boolean
}) {
  const { unitId, mode, sectionId = null, autoStart = true } = args
  const [payload, setPayload] = useState<SessionPayload | null>(null)
  const [loading, setLoading] = useState(autoStart)
  const [busy, setBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null)
  const [input, setInput] = useState<SessionInput>(EMPTY_SESSION_INPUT)
  const [revealed, setRevealed] = useState<RevealedAnswer | null>(null)
  const [submitted, setSubmitted] = useState<{
    itemId: string
    isCorrect: boolean | null
    correctChoiceIds: string[]
    modelAnswer: string | null
    answerSpec: PracticeAnswerSpec | null
    selfCheckCriteria: string[]
    explanation: string | null
    attemptId: string
  } | null>(null)
  const idempotencyKey = useRef<string>(crypto.randomUUID())
  const payloadRef = useRef<SessionPayload | null>(payload)
  payloadRef.current = payload
  const lastItemIdRef = useRef<string | null>(null)
  const startPendingRef = useRef(false)

  const start = useCallback(
    async (options?: { retryWrong?: boolean }) => {
      if (startPendingRef.current) return false
      startPendingRef.current = true
      setLoading(true)
      setPayload(null)
      setErrorCode(null)
      setInput(EMPTY_SESSION_INPUT)
      setSubmitted(null)
      setRevealed(null)
      idempotencyKey.current = crypto.randomUUID()
      lastItemIdRef.current = null
      try {
        const response = await requestSessionStart(() =>
          getOrStartSessionFn({
            data: {
              unitId,
              mode,
              sectionId,
              retryWrong: options?.retryWrong ?? false,
            },
          }),
        )
        if (response.ok) setPayload(response.data)
        else setErrorCode(response.code)
        return response.ok
      } finally {
        startPendingRef.current = false
        setLoading(false)
      }
    },
    [unitId, mode, sectionId],
  )

  useEffect(() => {
    if (autoStart) {
      void start()
    }
  }, [autoStart, start])

  const item: SessionItemView | null = payload?.item ?? null

  // تحضير المدخلات أو استعادة التغذية الراجعة عند الانتقال إلى سؤال مختلف فقط.
  useEffect(() => {
    if (!item) {
      if (lastItemIdRef.current !== null) {
        lastItemIdRef.current = null
        setInput(EMPTY_SESSION_INPUT)
        setSubmitted(null)
        setRevealed(null)
      }
      return
    }
    if (lastItemIdRef.current === item.itemId) return
    lastItemIdRef.current = item.itemId
    setSubmitted(null)
    setRevealed(null)

    if (item.feedback) {
      setInput({
        answer: item.feedback.studentAnswer ?? '',
        selected: item.feedback.selectedChoiceIds.filter((id) =>
          (item.practice?.choices ?? []).some((choice) => choice.id === id),
        ),
      })
      const shouldHydrateReveal =
        (item.itemType === 'practice' && item.answered) ||
        (item.itemType === 'exam_sub' && item.feedback.revealed)
      if (shouldHydrateReveal && item.feedback.attemptId) {
        const currentAttemptId = item.feedback.attemptId
        const currentItemId = item.itemId
        void revealSessionAnswerFn({ data: { attemptId: currentAttemptId } }).then((res) => {
          if (!res.ok || lastItemIdRef.current !== currentItemId) return
          setRevealed({
            attemptId: res.data.attemptId,
            modelAnswer: res.data.modelAnswer,
            answerSpec: res.data.answerSpec,
            methodologyTip: res.data.methodologyTip,
            selfCheckCriteria: res.data.selfCheckCriteria,
            subAnswers: res.data.subAnswers,
            explanation: res.data.explanation,
            selfAssessment: res.data.selfAssessment,
          })
          if (item.itemType === 'practice') {
            setSubmitted({
              itemId: currentItemId,
              attemptId: res.data.attemptId,
              isCorrect: res.data.isCorrect,
              correctChoiceIds: res.data.correctChoiceIds,
              modelAnswer: res.data.modelAnswer,
              answerSpec: res.data.answerSpec,
              selfCheckCriteria: res.data.selfCheckCriteria,
              explanation: res.data.explanation,
            })
          }
        })
      }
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
        : EMPTY_SESSION_INPUT,
    )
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
      : item.itemType === 'practice'
        ? canSubmitPracticeInput(item.practice, input)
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
        answerSpec: result.answerSpec,
        selfCheckCriteria: result.selfCheckCriteria,
        explanation: result.explanation,
      })
      setRevealed({
        attemptId: result.attemptId,
        modelAnswer: result.modelAnswer,
        answerSpec: result.answerSpec,
        methodologyTip: null,
        selfCheckCriteria: result.selfCheckCriteria,
        subAnswers: [],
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
        answerSpec: null,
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
        answerSpec: response.data.answerSpec,
        methodologyTip: response.data.methodologyTip,
        selfCheckCriteria: response.data.selfCheckCriteria,
        subAnswers: response.data.subAnswers,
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
      }
      setBusy(false)
    },
    [busy, item?.feedback?.attemptId, submitted?.attemptId],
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
      else {
        setPayload(response.data)
        setInput((current) =>
          inputAfterSessionItemChange(
            item?.itemId ?? null,
            response.data.item?.itemId ?? null,
            current,
          ),
        )
      }
      setSubmitted(null)
      setRevealed(null)
      setBusy(false)
    },
    [busy, item?.itemId, payload],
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
    start,
    restart: () => start({ retryWrong: false }),
    retryWrong: () => start({ retryWrong: true }),
    revealed,
    submitted,
    isExpired: errorCode === 'SESSION_EXPIRED',
    isContentGap: errorCode === 'CONTENT_GAP',
    isFinished: payload ? payload.session.status === 'completed' : false,
  }
}

export type LearningSession = ReturnType<typeof useLearningSession>
