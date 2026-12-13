import { useRef, useState } from 'react'
import { CheckIcon } from '#/components/layout/icons'
import { Alert, Badge, Card, EmptyState, SectionTitle } from '#/components/ui/primitives'
import {
  assessPracticeAttemptFn,
  type PracticeAssessment,
  type PracticeItemView,
  type SubmitPracticeResult,
  submitPracticeFn,
} from '#/features/learning/server/practice.fns'
import { appErrorMessage } from '#/lib/errors'

const SELF_ASSESSMENT: { value: PracticeAssessment; label: string }[] = [
  { value: 'precise', label: 'أجبت بدقة' },
  { value: 'incomplete', label: 'إجابتي ناقصة' },
  { value: 'needs_review', label: 'أحتاج إلى مراجعة' },
]

export function PracticeRunner({
  items,
  stats,
}: {
  items: PracticeItemView[]
  stats: { attempts: number; correct: number; accuracy: number }
}) {
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<SubmitPracticeResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keys = useRef(new Map<string, string>())

  const item = items[index] ?? null

  function keyFor(id: string) {
    const existing = keys.current.get(id)
    if (existing) return existing
    const created = crypto.randomUUID()
    keys.current.set(id, created)
    return created
  }

  async function submit() {
    if (!item || submitting) return
    if (item.selectionMode === 'open' ? !answer.trim() : selected.length === 0) return
    setSubmitting(true)
    setError(null)
    try {
      const response = await submitPracticeFn({
        data: {
          practiceId: item.id,
          choiceIds: item.selectionMode === 'open' ? [] : selected,
          studentAnswer: item.selectionMode === 'open' ? answer : '',
          idempotencyKey: keyFor(item.id),
        },
      })
      if (!response.ok) setError(response.message)
      else setResult(response.data)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setSubmitting(false)
    }
  }

  async function assess(value: PracticeAssessment) {
    if (!result || !item || item.selectionMode !== 'open') return
    setSubmitting(true)
    setError(null)
    try {
      const response = await assessPracticeAttemptFn({
        data: { attemptId: result.attemptId, assessment: value },
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setResult({ ...result, selfAssessment: value })
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setSubmitting(false)
    }
  }

  function toggleChoice(choiceId: string) {
    if (!item || result) return
    setSelected((current) => {
      if (item.selectionMode === 'single') return [choiceId]
      return current.includes(choiceId)
        ? current.filter((value) => value !== choiceId)
        : [...current, choiceId]
    })
  }

  function next(targetId?: string) {
    const targetIndex = targetId ? items.findIndex((entry) => entry.id === targetId) : index + 1
    const nextIndex = targetIndex >= 0 ? targetIndex : index + 1
    setIndex(Math.min(nextIndex, items.length - 1))
    setSelected([])
    setAnswer('')
    setResult(null)
    setError(null)
  }

  if (!item) {
    return (
      <EmptyState
        title="لا توجد تمارين منشورة"
        description="لم تُضف أسئلة تدريب لهذه الوحدة بعد، أو أنها ما زالت في المراجعة العلمية."
      />
    )
  }

  const canSubmit = item.selectionMode === 'open' ? answer.trim().length > 0 : selected.length > 0

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <SectionTitle
        title="التدريب"
        hint={`سؤال واحد في كل مرة — دقتك ${stats.accuracy}% من ${stats.attempts} إجابة مصححة.`}
        action={
          <Badge>
            {index + 1} / {items.length}
          </Badge>
        }
      />

      <Card className="space-y-4">
        <p className="lesson-prose text-[19px]">{item.prompt}</p>

        {item.selectionMode === 'open' ? (
          <label className="block">
            <span className="mb-1 block text-[16px] font-semibold text-text">إجابتك</span>
            <textarea
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              rows={5}
              maxLength={4000}
              disabled={result !== null || submitting}
              placeholder="اكتب إجابتك قبل الاطلاع على النموذج."
              className="w-full rounded-[8px] border-2 border-control-border px-3 py-2 text-[17px] leading-8 disabled:bg-surface-soft"
            />
          </label>
        ) : (
          <fieldset className="space-y-2">
            <legend className="mb-1 text-[15px] font-semibold text-muted">
              {item.selectionMode === 'multiple' ? 'اختر كل الإجابات الصحيحة' : 'اختر إجابة واحدة'}
            </legend>
            <ul className="space-y-2">
              {item.choices.map((choice) => {
                const isSelected = selected.includes(choice.id)
                const isCorrect = result?.correctChoiceIds.includes(choice.id) ?? false
                const isWrongPick = result !== null && isSelected && !isCorrect
                return (
                  <li key={choice.id}>
                    <button
                      type="button"
                      disabled={result !== null || submitting}
                      onClick={() => toggleChoice(choice.id)}
                      aria-pressed={isSelected}
                      className={`flex min-h-[56px] w-full items-center gap-3 rounded-[8px] border-2 px-4 py-3 text-start text-[17px] ${
                        isCorrect
                          ? 'border-success bg-success-soft'
                          : isWrongPick
                            ? 'border-danger bg-danger-soft'
                            : isSelected
                              ? 'border-primary bg-surface-soft'
                              : 'border-border'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-control-border text-[15px] font-semibold"
                      >
                        {isCorrect ? <CheckIcon className="text-success" /> : choice.id}
                      </span>
                      <span>{choice.body}</span>
                      {isSelected && !isCorrect ? (
                        <span className="ms-auto text-[15px] text-danger">اختيارك</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )}

        {result === null ? (
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!canSubmit || submitting}
            className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary disabled:opacity-60"
          >
            {submitting
              ? 'جارٍ التصحيح…'
              : item.selectionMode === 'open'
                ? 'أرسل إجابتي'
                : 'تحقق من الإجابة'}
          </button>
        ) : item.selectionMode === 'open' ? (
          <div className="space-y-3">
            <Alert tone="info" title="تم حفظ إجابتك">
              قارن محاولتك بالنموذج، ثم قيّم إجابتك بصدق.
            </Alert>
            {result.modelAnswer ? (
              <div className="rounded-[8px] bg-surface-soft p-3">
                <p className="text-[15px] font-semibold text-secondary">الإجابة النموذجية</p>
                <p className="mt-1 whitespace-pre-line text-[17px] leading-8">
                  {result.modelAnswer}
                </p>
              </div>
            ) : null}
            {result.selfCheckCriteria.length > 0 ? (
              <div>
                <p className="text-[15px] font-semibold text-muted">عناصر التحقق</p>
                <ul className="mt-1 list-inside list-disc text-[15px] leading-7 text-muted">
                  {result.selfCheckCriteria.map((criterion) => (
                    <li key={criterion}>{criterion}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {result.explanation ? (
              <p className="text-[15px] leading-7 text-muted">{result.explanation}</p>
            ) : null}
            <div>
              <p className="mb-1 text-[16px] font-semibold">قيّم إجابتك</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                {SELF_ASSESSMENT.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={submitting}
                    onClick={() => void assess(option.value)}
                    aria-pressed={result.selfAssessment === option.value}
                    className={`min-h-[52px] flex-1 rounded-[8px] border-2 px-3 text-[16px] font-semibold ${
                      result.selfAssessment === option.value
                        ? 'border-primary bg-surface-soft text-primary'
                        : 'border-border text-text'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => next()}
              className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary"
            >
              السؤال التالي
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <Alert
              tone={result.isCorrect ? 'success' : 'danger'}
              title={result.isCorrect ? 'إجابة صحيحة' : 'إجابة غير صحيحة'}
            >
              <p className="leading-8">{result.explanation}</p>
            </Alert>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => next()}
                className="inline-flex h-[52px] flex-1 items-center justify-center rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary"
              >
                السؤال التالي
              </button>
              {result.relatedPracticeId ? (
                <button
                  type="button"
                  onClick={() => next(result.relatedPracticeId ?? undefined)}
                  className="inline-flex h-[52px] flex-1 items-center justify-center rounded-[8px] border-2 border-control-border px-5 text-[17px] font-semibold text-link"
                >
                  تدريب بديل على نفس المفهوم
                </button>
              ) : null}
            </div>
          </div>
        )}

        {error ? <Alert tone="danger">{error}</Alert> : null}
      </Card>

      <p className="text-center text-[15px] text-muted">
        التصحيح يتم على الخادم، ولا تُرسل الإجابة الصحيحة أو النموذج قبل تسليم إجابتك.
      </p>
    </div>
  )
}
