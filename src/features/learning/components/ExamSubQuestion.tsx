import { useRef, useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import {
  assessExamAttemptFn,
  recordExamAttemptFn,
  revealExamAnswerFn,
} from '#/features/learning/server/exam.fns'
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
  onFocusItem,
}: {
  subQuestion: ExamQuestionView['subQuestions'][number]
  attempt: ExamAttemptView | null
  onFocusItem: () => void
}) {
  const [answer, setAnswer] = useState(attempt?.studentAnswer ?? '')
  const [attemptId, setAttemptId] = useState<string | null>(attempt?.attemptId ?? null)
  const [revealed, setRevealed] = useState(false)
  const [modelAnswer, setModelAnswer] = useState<string | null>(null)
  const [criteria, setCriteria] = useState<string[]>([])
  const [assessment, setAssessment] = useState(attempt?.selfAssessment ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keyRef = useRef<string>(crypto.randomUUID())

  async function saveAttempt() {
    onFocusItem()
    setBusy(true)
    setError(null)
    try {
      const response = await recordExamAttemptFn({
        data: {
          subQuestionId: subQuestion.id,
          studentAnswer: answer,
          idempotencyKey: keyRef.current,
        },
      })
      if (!response.ok) setError(appErrorMessage(response.code as AppErrorCode))
      else setAttemptId(response.data.attemptId)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  async function reveal() {
    if (!attemptId) return
    onFocusItem()
    setBusy(true)
    setError(null)
    try {
      const response = await revealExamAnswerFn({ data: { attemptId } })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
      } else {
        setModelAnswer(response.data.modelAnswer)
        setCriteria(response.data.criteria)
        setRevealed(true)
      }
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  async function assess(value: (typeof SELF_ASSESSMENT)[number]['value']) {
    if (!attemptId) return
    onFocusItem()
    setBusy(true)
    setError(null)
    try {
      const response = await assessExamAttemptFn({ data: { attemptId, assessment: value } })
      if (!response.ok) setError(appErrorMessage(response.code as AppErrorCode))
      else setAssessment(value)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  function startNewAttempt() {
    onFocusItem()
    keyRef.current = crypto.randomUUID()
    setAnswer('')
    setAttemptId(null)
    setRevealed(false)
    setModelAnswer(null)
    setCriteria([])
    setAssessment(null)
    setError(null)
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
              onChange={(event) => setAnswer(event.target.value)}
              rows={4}
              disabled={Boolean(attemptId) || busy}
              placeholder="اكتب محاولتك هنا، أو ثبّت أنك حاولت قبل كشف النموذج."
              className="w-full rounded-[8px] border-2 border-control-border px-3 py-2 text-[17px] leading-8 disabled:bg-surface-soft"
            />
          </label>
          {!attemptId ? (
            <button
              type="button"
              onClick={() => void saveAttempt()}
              disabled={busy}
              className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary disabled:opacity-60"
            >
              {busy ? 'جارٍ الحفظ…' : 'أرسل محاولتي'}
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-[15px] text-success">
                محاولتك محفوظة. يمكنك الآن كشف الإجابة النموذجية.
              </p>
              <button
                type="button"
                onClick={() => void reveal()}
                disabled={busy}
                className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] border-2 border-control-border px-5 text-[17px] font-semibold text-link disabled:opacity-60"
              >
                {busy
                  ? 'جارٍ التحميل…'
                  : attempt?.revealed
                    ? 'عرض الإجابة النموذجية'
                    : 'كشف الإجابة النموذجية'}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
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
                  disabled={busy}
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
          <Button size="sm" tone="ghost" onClick={startNewAttempt}>
            محاولة جديدة
          </Button>
        </>
      )}

      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  )
}
