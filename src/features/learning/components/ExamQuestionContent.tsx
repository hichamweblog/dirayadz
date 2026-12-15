import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import { buildExamAttemptBatch } from '#/features/learning/logic/exam-presentation'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import { recordExamAttemptBatchFn } from '#/features/learning/server/exam.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { readDraft, saveDraft } from '../logic/draft'
import { latestBy } from '../logic/path'
import { ExamSubQuestion } from './ExamSubQuestion'
import { BookSegments, InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'

export function ExamQuestionContent({
  question,
  scope,
  attempts,
  onAttemptSaved,
  onFocusItem,
}: {
  question: ExamQuestionView
  scope: string
  attempts: ExamAttemptView[]
  onAttemptSaved: (attempt: ExamAttemptView) => void
  onFocusItem: () => void
}) {
  const [attemptsBySubQuestion, setAttemptsBySubQuestion] = useState(() => {
    return latestBy(
      attempts.filter((a) => question.subQuestions.some((s) => s.id === a.subQuestionId)),
      (a) => a.subQuestionId,
    )
  })
  const [answers, setAnswers] = useState(
    () =>
      new Map(
        [...attemptsBySubQuestion].map(([subQuestionId, attempt]) => [
          subQuestionId,
          attempt.studentAnswer ?? '',
        ]),
      ),
  )
  const [busy, setBusy] = useState(false)
  const [onPaper, setOnPaper] = useState(false)
  const hasBlank = question.subQuestions.some(
    (s) => !attemptsBySubQuestion.has(s.id) && !answers.get(s.id)?.trim(),
  )
  const [error, setError] = useState<string | null>(null)
  const idempotencyKeys = useRef(new Map<string, string>())
  const previous = useRef(new Map([...attemptsBySubQuestion].map(([id, a]) => [id, a.attemptId])))
  useEffect(() => {
    for (const { id } of question.subQuestions) {
      const draft = readDraft(scope, id)
      if (!draft || draft.previous !== (previous.current.get(id) ?? null)) continue
      idempotencyKeys.current.set(id, draft.key)
      setAttemptsBySubQuestion((current) => {
        const next = new Map(current)
        next.delete(id)
        return next
      })
      setAnswers((current) => new Map(current).set(id, draft.answer))
    }
  }, [question, scope])

  const sourceCoversPassage =
    question.sourceText &&
    (Boolean(question.passage?.includes(question.sourceText.body.slice(0, 24))) ||
      Boolean(
        question.sourceText.reference && question.passage?.includes(question.sourceText.reference),
      ))
  const showSeparatePassage = Boolean(question.passage) && !sourceCoversPassage
  const showMainPrompt =
    question.subQuestions.length !== 1 || question.subQuestions[0]?.prompt !== question.prompt

  async function submitAnswers(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return

    const pending = buildExamAttemptBatch(
      question.subQuestions,
      answers,
      new Set(attemptsBySubQuestion.keys()),
    )
    if (pending.length === 0) return
    if (hasBlank && !onPaper) return

    const batch = pending.map((item) => {
      let idempotencyKey = idempotencyKeys.current.get(item.subQuestionId)
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID()
        idempotencyKeys.current.set(item.subQuestionId, idempotencyKey)
        saveDraft(scope, item.subQuestionId, {
          answer: item.studentAnswer,
          selected: [],
          previous: previous.current.get(item.subQuestionId) ?? null,
          key: idempotencyKey,
        })
      }
      return { ...item, idempotencyKey, confirmedOnPaper: onPaper && !item.studentAnswer.trim() }
    })

    setBusy(true)
    setError(null)
    try {
      const response = await recordExamAttemptBatchFn({ data: { attempts: batch } })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }

      const nextAttempts = new Map(attemptsBySubQuestion)
      for (const saved of response.data.attempts) {
        const attempt = {
          ...saved,
          revealed: false,
          selfAssessment: null,
        }
        nextAttempts.set(saved.subQuestionId, attempt)
        previous.current.set(saved.subQuestionId, saved.attemptId)
        saveDraft(scope, saved.subQuestionId, null)
        onAttemptSaved(attempt)
      }
      setAttemptsBySubQuestion(nextAttempts)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  function updateAnswer(subQuestionId: string, answer: string) {
    setOnPaper(false)
    const key = idempotencyKeys.current.get(subQuestionId) ?? crypto.randomUUID()
    idempotencyKeys.current.set(subQuestionId, key)
    if (
      !saveDraft(scope, subQuestionId, {
        key,
        answer,
        selected: [],
        previous: previous.current.get(subQuestionId) ?? null,
      })
    )
      setError('تعذّر حفظ المسودة في هذا المتصفح. أبقِ الصفحة مفتوحة حتى الإرسال.')
    setAnswers((current) => new Map(current).set(subQuestionId, answer))
  }

  function startNewAttempt(subQuestionId: string) {
    setAttemptsBySubQuestion((current) => {
      const next = new Map(current)
      next.delete(subQuestionId)
      return next
    })
    idempotencyKeys.current.set(subQuestionId, crypto.randomUUID())
    updateAnswer(subQuestionId, '')
  }

  return (
    <div className="space-y-4">
      {question.sourceText ? <ScripturalSourceCard source={question.sourceText} /> : null}

      {showSeparatePassage && question.passage ? (
        <div className="rounded-card border-2 border-border bg-surface-soft p-4">
          <p className="mb-1.5 text-[16px] font-bold text-primary">السند والسياق</p>
          <BookSegments body={question.passage} />
        </div>
      ) : null}

      {showMainPrompt ? (
        <p className="lesson-prose">
          <InlineFormattedText text={question.prompt} />
        </p>
      ) : null}

      <form onSubmit={(event) => void submitAnswers(event)} className="space-y-3">
        <ol className="space-y-3">
          {question.subQuestions.map((subQuestion) => {
            const attempt = attemptsBySubQuestion.get(subQuestion.id) ?? null
            return (
              <li key={`${subQuestion.id}:${attempt?.attemptId ?? 'draft'}`}>
                <ExamSubQuestion
                  subQuestion={subQuestion}
                  attempt={attempt}
                  onSaved={onAttemptSaved}
                  answer={answers.get(subQuestion.id) ?? ''}
                  busy={busy}
                  onAnswerChange={(answer) => updateAnswer(subQuestion.id, answer)}
                  onNewAttempt={() => startNewAttempt(subQuestion.id)}
                  onFocusItem={onFocusItem}
                />
              </li>
            )
          })}
        </ol>

        {hasBlank ? (
          <label className="flex min-h-12 items-center gap-3 text-base">
            <input
              className="size-5 shrink-0 accent-primary"
              type="checkbox"
              disabled={busy}
              checked={onPaper}
              onChange={(e) => setOnPaper(e.target.checked)}
            />
            حاولت الإجابة على الورق عن الأجزاء التي تركتها فارغة.
          </label>
        ) : null}
        {attemptsBySubQuestion.size < question.subQuestions.length ? (
          <Button
            type="submit"
            size="lg"
            disabled={busy || (hasBlank && !onPaper)}
            className="w-full"
          >
            {busy ? 'جارٍ حفظ الإجابات…' : 'إرسال جميع الإجابات'}
          </Button>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
      </form>
    </div>
  )
}
