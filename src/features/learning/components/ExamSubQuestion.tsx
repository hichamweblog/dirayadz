import { useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import { getRevealedStudentAnswer } from '#/features/learning/logic/exam-presentation'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import { assessExamAttemptFn, revealExamAnswerFn } from '#/features/learning/server/exam.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { InlineFormattedText } from './lesson/BookSegments'

const SELF_ASSESSMENT = [
  { value: 'precise', label: 'أجبت بدقة' },
  { value: 'incomplete', label: 'إجابتي ناقصة' },
  { value: 'needs_review', label: 'أحتاج إلى مراجعة' },
] as const

export function ExamSubQuestion({
  subQuestion,
  attempt,
  answer,
  busy,
  onAnswerChange,
  onNewAttempt,
  onFocusItem,
}: {
  subQuestion: ExamQuestionView['subQuestions'][number]
  attempt: ExamAttemptView | null
  answer: string
  busy: boolean
  onAnswerChange: (answer: string) => void
  onNewAttempt: () => void
  onFocusItem: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const [revealedStudentAnswer, setRevealedStudentAnswer] = useState<string | null>(null)
  const [modelAnswer, setModelAnswer] = useState<string | null>(null)
  const [criteria, setCriteria] = useState<string[]>([])
  const [assessment, setAssessment] = useState(attempt?.selfAssessment ?? null)
  const [requestBusy, setRequestBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const disabled = busy || requestBusy

  async function reveal() {
    if (!attempt) return
    onFocusItem()
    setRequestBusy(true)
    setError(null)
    try {
      const response = await revealExamAnswerFn({ data: { attemptId: attempt.attemptId } })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
      } else {
        setRevealedStudentAnswer(response.data.studentAnswer)
        setModelAnswer(response.data.modelAnswer)
        setCriteria(response.data.criteria)
        setRevealed(true)
      }
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setRequestBusy(false)
    }
  }

  async function assess(value: (typeof SELF_ASSESSMENT)[number]['value']) {
    if (!attempt) return
    onFocusItem()
    setRequestBusy(true)
    setError(null)
    try {
      const response = await assessExamAttemptFn({
        data: { attemptId: attempt.attemptId, assessment: value },
      })
      if (!response.ok) setError(appErrorMessage(response.code as AppErrorCode))
      else setAssessment(value)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setRequestBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded-[12px] border border-border p-4">
      <p className="text-[18px] leading-8">
        {subQuestion.label ? <span className="font-semibold">{subQuestion.label}) </span> : null}
        <InlineFormattedText text={subQuestion.prompt} />
      </p>

      {!revealed ? (
        <>
          <label className="block">
            <span className="mb-1 block text-[16px] font-semibold text-text">إجابتك</span>
            <textarea
              value={answer}
              onFocus={onFocusItem}
              onChange={(event) => onAnswerChange(event.target.value)}
              rows={4}
              maxLength={4000}
              disabled={Boolean(attempt) || disabled}
              placeholder="اكتب محاولتك هنا"
              className="w-full rounded-[8px] border-2 border-control-border px-3 py-2 text-[17px] leading-8 disabled:bg-surface-soft"
            />
          </label>
          {attempt ? (
            <div className="space-y-2">
              <Button type="button" size="lg" disabled className="w-full">
                تم إرسال المحاولة
              </Button>
              <p className="text-[15px] text-success">محاولتك محفوظة.</p>
              <button
                type="button"
                onClick={() => void reveal()}
                disabled={disabled}
                className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] border-2 border-control-border px-5 text-[17px] font-semibold text-link disabled:opacity-60"
              >
                {requestBusy
                  ? 'جارٍ التحميل…'
                  : attempt.revealed
                    ? 'عرض الإجابة النموذجية'
                    : 'كشف الإجابة النموذجية'}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="rounded-[8px] border border-border bg-surface p-3.5">
            <p className="text-[15px] font-semibold text-muted">إجابتك</p>
            <p className="mt-1 whitespace-pre-line text-[17px] leading-8">
              {getRevealedStudentAnswer(revealedStudentAnswer, attempt?.studentAnswer ?? null) ||
                'لم تُكتب إجابة.'}
            </p>
          </div>
          {modelAnswer ? (
            <div className="rounded-[8px] bg-surface-soft p-3.5">
              <p className="text-[15px] font-semibold text-secondary">الإجابة النموذجية</p>
              <p className="mt-1 whitespace-pre-line text-[17px] leading-8">
                <InlineFormattedText text={modelAnswer} />
              </p>
            </div>
          ) : null}
          {criteria.length > 0 ? (
            <div>
              <p className="text-[15px] font-semibold text-muted">عناصر التصحيح الذاتي</p>
              <ul className="mt-1 list-inside list-disc text-[15px] leading-7 text-muted">
                {criteria.map((criterion) => (
                  <li key={criterion}>
                    <InlineFormattedText text={criterion} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            <p className="mb-1 text-[16px] font-semibold">قيّم إجابتك</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {SELF_ASSESSMENT.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => void assess(option.value)}
                  aria-pressed={assessment === option.value}
                  className={`min-h-[52px] flex-1 rounded-[8px] border-2 px-3 text-[16px] font-semibold ${
                    assessment === option.value
                      ? 'border-primary bg-surface-soft text-primary'
                      : 'border-border text-text'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {assessment ? (
              <p className="mt-2 text-[15px] text-success">حُفظ تقييمك الذاتي.</p>
            ) : null}
          </div>
          <Button type="button" size="sm" tone="ghost" disabled={disabled} onClick={onNewAttempt}>
            محاولة جديدة
          </Button>
        </>
      )}

      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  )
}
