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
  onSaved,
  answer,
  busy,
  onAnswerChange,
  onNewAttempt,
  onFocusItem,
}: {
  subQuestion: ExamQuestionView['subQuestions'][number]
  attempt: ExamAttemptView | null
  onSaved: (attempt: ExamAttemptView) => void
  answer: string
  busy: boolean
  onAnswerChange: (answer: string) => void
  onNewAttempt: () => void
  onFocusItem: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const [revealedStudentAnswer, setRevealedStudentAnswer] = useState<string | null>(null)
  const [modelAnswer, setModelAnswer] = useState<string | null>(null)
  const [tip, setTip] = useState<string | null>(null)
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
        setTip(response.data.methodologyTip)
        setCriteria(response.data.criteria)
        setRevealed(true)
        onSaved({ ...attempt, revealed: true, selfAssessment: assessment })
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
      else {
        setAssessment(value)
        onSaved({ ...attempt, revealed: true, selfAssessment: value })
      }
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setRequestBusy(false)
    }
  }

  return (
    <div className="space-y-3 border-t-2 border-border py-4">
      <p className="lesson-prose">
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
              className="w-full rounded-control border-2 border-control-border bg-surface px-3 py-2 text-[17px] leading-8 disabled:bg-surface-soft"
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
                className="inline-flex min-h-[52px] w-full items-center justify-center rounded-control border-2 border-text bg-surface px-5 py-2 text-[17px] font-semibold text-text shadow-hard-sm disabled:opacity-60"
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
          <div className="rounded-control border-2 border-border bg-surface p-3.5">
            <p className="text-[15px] font-semibold text-muted">إجابتك</p>
            <p className="mt-1 whitespace-pre-line text-[17px] leading-8">
              {getRevealedStudentAnswer(revealedStudentAnswer, attempt?.studentAnswer ?? null) ||
                'لم تُكتب إجابة.'}
            </p>
          </div>
          {modelAnswer ? (
            <div className="rounded-control border-2 border-text bg-surface-soft p-3.5 shadow-hard-sm">
              <p className="text-[15px] font-semibold text-secondary">الإجابة النموذجية</p>
              <p className="mt-1 whitespace-pre-line text-[17px] leading-8">
                <InlineFormattedText text={modelAnswer} />
              </p>
            </div>
          ) : null}
          {tip ? (
            <p className="rounded-control border-2 border-warning bg-warning-soft p-4 leading-7">
              <strong>نصيحة التصحيح: </strong>
              <InlineFormattedText text={tip} />
            </p>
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
                  className={`min-h-[52px] flex-1 rounded-control border-2 px-3 text-[16px] font-semibold transition ${
                    assessment === option.value
                      ? 'border-primary bg-surface-soft text-primary shadow-hard-sm'
                      : 'border-border bg-surface text-text hover:bg-surface-soft'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {assessment ? (
              <p className="mt-2 text-base text-success" role="status">
                ✓ حُفظ تقييمك الذاتي.{' '}
                {assessment === 'precise'
                  ? 'انتقل إلى سؤال آخر.'
                  : 'راجع ما فاتك، ثم حاول من جديد دون النظر إلى النموذج.'}
              </p>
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
