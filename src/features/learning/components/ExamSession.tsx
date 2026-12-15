import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { useLearningSession } from '../hooks/use-learning-session'
import { Attribution } from './Attribution'
import { InlineFormattedText } from './lesson/BookSegments'
import { QuestionAnalysisCard } from './QuestionAnalysisCard'
import {
  GapNotice,
  SessionAlerts,
  SessionFinished,
  SessionGuidanceBadge,
  SessionHeader,
  SessionLoading,
} from './SessionShell'

type Props = {
  unitId: string
  sectionId?: string | null
  onActiveItemChange?: (itemId: string | null) => void
}

type Step = 'answer' | 'reveal' | 'assess'

/**
 * جلسة البكالوريا: الكتابة على ورقة الإجابة أولاً، ثم التأكيد، ثم الكشف، ثم
 * التقييم الذاتي. لا رقم درجة ولا نموذج قبل الكتابة (PRD §9.4).
 */
export function ExamSession({ unitId, sectionId = null, onActiveItemChange }: Props) {
  const session = useLearningSession({ unitId, mode: 'exam', sectionId })
  const { item } = session
  const [confirmed, setConfirmed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    onActiveItemChange?.(item?.itemId ?? null)
  }, [item?.itemId, onActiveItemChange])

  useEffect(() => {
    if (!item) return
    setConfirmed(false)
    heading.current?.focus({ preventScroll: true })
  }, [item])

  // المرحلة مشتقّة من الحالة المحفوظة: تعمل أيضاً بعد تحديث الصفحة.
  const attemptId = session.submitted?.attemptId || item?.feedback?.attemptId || null
  const step: Step =
    session.revealed !== null || item?.feedback?.revealed
      ? 'assess'
      : attemptId !== null
        ? 'reveal'
        : 'answer'

  if (session.loading) return <SessionLoading />
  if (session.isContentGap && !session.payload)
    return <GapNotice session={session} unitId={unitId} />

  const finished = session.isFinished || (session.payload !== null && session.item === null)

  return (
    <div className="mx-auto max-w-[1080px] gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <SessionHeader session={session} />
        <SessionAlerts session={session} />
        {finished ? (
          <SessionFinished session={session} unitId={unitId} />
        ) : item?.exam ? (
          <section className="space-y-5 border-t-2 border-border pt-5">
            <h3 className="text-xl text-secondary" tabIndex={-1} ref={heading}>
              فرع السؤال {item.ordinal + 1}
            </h3>
            <Attribution
              format={
                item.exam.kind === 'bac'
                  ? 'bac'
                  : item.exam.kind === 'extraction'
                    ? 'extraction'
                    : 'suggested'
              }
              year={item.exam.year}
            />
            <SessionGuidanceBadge session={session} />
            <div className="flex flex-wrap items-center gap-2">
              {item.exam.topic ? <Badge>{item.exam.topic}</Badge> : null}
              {item.exam.label ? <Badge tone="info">{item.exam.label}</Badge> : null}
            </div>
            {item.exam.passage ? (
              <figure className="rounded-control border-2 border-border bg-surface-soft p-4">
                <figcaption className="mb-2 text-base font-semibold text-muted">السند</figcaption>
                <p className="lesson-prose whitespace-pre-line">
                  <InlineFormattedText text={item.exam.passage} />
                </p>
              </figure>
            ) : null}
            <p className="lesson-prose">
              <InlineFormattedText text={item.exam.prompt} />
            </p>

            {item.exam.commandVerb ? (
              <Alert tone="info" title="كيف تُجيب؟">
                فعل الأمر: {item.exam.commandVerb}. التزم بشكل الإجابة الذي طلبه السؤال، واكتبه على
                ورقة الإجابة لا هنا.
              </Alert>
            ) : null}

            <label className="block">
              خلاصة ما كتبته على الورقة (كلمات مفتاحية، اختياري)
              <textarea
                value={session.input.answer}
                onChange={(event) => session.remember({ answer: event.target.value, selected: [] })}
                rows={3}
                maxLength={4000}
                disabled={session.busy || step !== 'answer'}
                placeholder="مثال: التعريف، الدليل، وجه الاستدلال."
                className={`${inputClass} leading-8 disabled:bg-surface-soft`}
              />
            </label>

            {step === 'answer' ? (
              <div className="space-y-3">
                <label className="flex min-h-14 items-start gap-3 rounded-control border-2 border-control-border p-3">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    className="mt-1 size-5"
                  />
                  <span className="text-[16px] leading-7">
                    كتبت إجابتي كاملة على ورقة الإجابة، وأريد مقارنتها بالنموذج.
                  </span>
                </label>
                <Button
                  className="w-full"
                  disabled={!confirmed || session.busy}
                  onClick={() => void session.submit()}
                >
                  {session.busy ? 'جارٍ التسجيل…' : 'أرسلت إجابتي على الورقة'}
                </Button>
              </div>
            ) : step === 'reveal' ? (
              <div className="space-y-3">
                <Button
                  className="w-full"
                  disabled={session.busy}
                  onClick={() => void session.reveal()}
                >
                  اكشف الإجابة النموذجية
                </Button>
                <p className="text-[15px] text-muted">لن يُكشف النموذج قبل تسجيل إجابتك.</p>
              </div>
            ) : (
              <div className="space-y-4 rounded-control border-2 border-border bg-surface-tint/40 p-4">
                {session.revealed?.modelAnswer ? (
                  <div>
                    <p className="mb-1 text-base font-semibold text-muted">الإجابة النموذجية</p>
                    <p className="lesson-prose">
                      <InlineFormattedText text={session.revealed.modelAnswer} />
                    </p>
                  </div>
                ) : (
                  <p className="text-[15px] text-muted">
                    لا تتوفر إجابة نموذجية لهذا الفرع؛ بلّغ عن النقص ليعالج في لوحة المحتوى.
                  </p>
                )}
                {session.revealed?.explanation ? (
                  <p className="text-[16px] leading-8">{session.revealed.explanation}</p>
                ) : null}
                <div className="space-y-2">
                  <p className="text-base font-semibold text-muted">قيّم إجابتك مقابل النموذج</p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['precise', 'مطابقة'],
                        ['incomplete', 'ناقصة'],
                        ['needs_review', 'بعيدة'],
                      ] as const
                    ).map(([value, label]) => (
                      <Button
                        key={value}
                        tone={session.revealed?.selfAssessment === value ? 'primary' : 'secondary'}
                        disabled={session.busy}
                        onClick={() => void session.assess(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <Button
                  className="w-full"
                  disabled={session.busy}
                  onClick={() => void session.next('not_scored')}
                >
                  الفرع التالي
                </Button>
              </div>
            )}

            {session.errorText ? <Alert tone="danger">{session.errorText}</Alert> : null}
          </section>
        ) : null}
      </div>
      <aside className="mt-4 space-y-4 lg:mt-0">
        {item ? <QuestionAnalysisCard item={item} revealed={session.revealed} /> : null}
        <Card>
          <SectionTitle title="لماذا الورقة أولاً؟" />
          <p className="text-[15px] leading-7 text-muted">
            في البكالوريا تكتب على الورقة لا في التطبيق. نعيد نفس الشروط: اكتب، أكّد، ثم قارن
            بالنموذج وقيّم نفسك بمعايير التصحيح.
          </p>
        </Card>
      </aside>
    </div>
  )
}
