import { useRef, useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import { buildExamAttemptBatch } from '#/features/learning/logic/exam-presentation'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import { recordExamAttemptBatchFn } from '#/features/learning/server/exam.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { ExamSubQuestion } from './ExamSubQuestion'
import { BookSegments, InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'

export function ExamQuestionContent({
  question,
  attempts,
  onAttemptSaved,
  onFocusItem,
}: {
  question: ExamQuestionView
  attempts: ExamAttemptView[]
  onAttemptSaved: (subQuestionId: string) => void
  onFocusItem: () => void
}) {
  const [attemptsBySubQuestion, setAttemptsBySubQuestion] = useState(() => {
    const latestAttempts = new Map<string, ExamAttemptView>()
    for (const attempt of attempts) {
      if (!latestAttempts.has(attempt.subQuestionId)) {
        latestAttempts.set(attempt.subQuestionId, attempt)
      }
    }
    return latestAttempts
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
  const [error, setError] = useState<string | null>(null)
  const idempotencyKeys = useRef(new Map<string, string>())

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

    const batch = pending.map((item) => {
      let idempotencyKey = idempotencyKeys.current.get(item.subQuestionId)
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID()
        idempotencyKeys.current.set(item.subQuestionId, idempotencyKey)
      }
      return { ...item, idempotencyKey }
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
        nextAttempts.set(saved.subQuestionId, {
          ...saved,
          revealed: false,
          selfAssessment: null,
        })
        onAttemptSaved(saved.subQuestionId)
      }
      setAttemptsBySubQuestion(nextAttempts)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  function updateAnswer(subQuestionId: string, answer: string) {
    setAnswers((current) => new Map(current).set(subQuestionId, answer))
  }

  function startNewAttempt(subQuestionId: string) {
    setAttemptsBySubQuestion((current) => {
      const next = new Map(current)
      next.delete(subQuestionId)
      return next
    })
    setAnswers((current) => new Map(current).set(subQuestionId, ''))
    idempotencyKeys.current.set(subQuestionId, crypto.randomUUID())
  }

  return (
    <div className="space-y-4">
      {question.sourceText ? <ScripturalSourceCard source={question.sourceText} /> : null}

      {showSeparatePassage && question.passage ? (
        <div className="rounded-[10px] border border-border bg-surface-soft p-4">
          <p className="mb-1.5 text-[16px] font-bold text-primary">السند والسياق</p>
          <BookSegments body={question.passage} />
        </div>
      ) : null}

      {showMainPrompt ? (
        <p className="text-[19px] leading-8 font-medium text-text">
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

        {attemptsBySubQuestion.size < question.subQuestions.length ? (
          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {busy ? 'جارٍ حفظ الإجابات…' : 'إرسال جميع الإجابات'}
          </Button>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
      </form>
    </div>
  )
}
