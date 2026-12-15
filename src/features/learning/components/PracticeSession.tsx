import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { type LearningSession, useLearningSession } from '../hooks/use-learning-session'
import { shufflePracticeChoices } from '../logic/practice-choices'
import { Attribution } from './Attribution'
import { InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'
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
  mode?: 'practice' | 'understanding'
  sectionId?: string | null
  onActiveItemChange?: (itemId: string | null) => void
}

/** جلسة تدريب مُدارة من الخادم: سؤال واحد، تصحيح فوري، ثم السؤال التالي. */
export function PracticeSession({
  unitId,
  mode = 'practice',
  sectionId = null,
  onActiveItemChange,
}: Props) {
  const session = useLearningSession({ unitId, mode, sectionId })
  const { item } = session
  const [choices, setChoices] = useState<{ id: string; body: string }[]>([])
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    onActiveItemChange?.(item?.itemId ?? null)
  }, [item?.itemId, onActiveItemChange])

  useEffect(() => {
    if (item?.practice) setChoices(shufflePracticeChoices(item.practice.choices))
    heading.current?.focus({ preventScroll: true })
  }, [item?.practice])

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
        ) : item?.practice ? (
          <PracticeQuestion session={session} item={item} choices={choices} heading={heading} />
        ) : null}
      </div>
      <aside className="mt-4 space-y-4 lg:mt-0">
        {item ? <QuestionAnalysisCard item={item} revealed={session.revealed} /> : null}
        <Card>
          <SectionTitle title="كيف تُصحَّح إجابتي؟" />
          <p className="text-[15px] leading-7 text-muted">
            الاختيارات تُصحَّح في الخادم فوراً. الأسئلة الكتابية تُقارن بالإجابة النموذجية ثم تُقيّمها أنت
            بمعايير التصحيح — لا نمنحك رقماً عن إتقان لم يُقَس.
          </p>
        </Card>
      </aside>
    </div>
  )
}

function PracticeQuestion(props: {
  session: LearningSession
  item: NonNullable<LearningSession['item']>
  choices: { id: string; body: string }[]
  heading: React.RefObject<HTMLHeadingElement | null>
}) {
  const { session, item, choices, heading } = props
  const practice = item.practice
  if (!practice) return null
  const answered = session.submitted?.itemId === item.itemId ? session.submitted : null
  const resumed = answered === null && item.answered
  const isWritten = practice.selectionMode === 'open'

  return (
    <section className="space-y-5 border-t-2 border-border pt-5">
      <h3 className="text-xl text-secondary" tabIndex={-1} ref={heading}>
        السؤال {item.ordinal + 1}
      </h3>
      <Attribution format={practice.selectionMode} source={practice.source} />
      <SessionGuidanceBadge session={session} />
      {practice.sourceText && !practice.prompt.includes(practice.sourceText.body) ? (
        <ScripturalSourceCard source={practice.sourceText} />
      ) : null}
      <p className="lesson-prose">
        <InlineFormattedText text={practice.prompt} />
      </p>

      {isWritten ? (
        <label className="block">
          إجابتك
          <textarea
            value={session.input.answer}
            onChange={(event) => session.remember({ answer: event.target.value, selected: [] })}
            rows={5}
            maxLength={4000}
            disabled={session.busy || answered !== null}
            placeholder="اكتب إجابتك قبل الاطلاع على النموذج."
            className={`${inputClass} leading-8 disabled:bg-surface-soft`}
          />
        </label>
      ) : (
        <fieldset className="min-w-0 space-y-2" disabled={session.busy || answered !== null}>
          <legend className="mb-2 text-base text-muted">
            {practice.selectionMode === 'multiple'
              ? 'اختر كل الإجابات الصحيحة'
              : 'اختر إجابة واحدة'}
          </legend>
          {choices.map((choice, index) => {
            const selected = session.input.selected.includes(choice.id)
            const correct = answered?.correctChoiceIds.includes(choice.id)
            const wrong = answered !== null && selected && !correct
            const style = correct
              ? 'border-success bg-success-soft'
              : wrong
                ? 'border-danger bg-danger-soft'
                : selected
                  ? 'border-primary bg-surface-soft'
                  : 'border-control-border enabled:hover:border-primary enabled:hover:shadow-hard-sm'
            return (
              <button
                key={choice.id}
                type="button"
                className={`flex min-h-14 w-full items-center gap-3 rounded-control border-2 px-3 py-3 text-start ${style}`}
                aria-pressed={selected}
                onClick={() => session.toggleChoice(choice.id)}
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-control border-2 border-current text-base font-bold"
                >
                  {correct ? '✓' : wrong ? '✕' : index + 1}
                </span>
                <span className="min-w-0">
                  <InlineFormattedText text={choice.body} />
                  {correct || wrong ? (
                    <span className={`block text-base ${correct ? 'text-success' : 'text-danger'}`}>
                      {correct ? (selected ? 'اختيارك صحيح' : 'إجابة صحيحة') : 'اختيارك غير صحيح'}
                    </span>
                  ) : null}
                </span>
              </button>
            )
          })}
        </fieldset>
      )}

      {resumed ? (
        <div className="space-y-3 rounded-control border-2 border-border bg-surface-tint/40 p-4">
          <p className="text-base font-semibold text-muted">أجبت عن هذا السؤال في هذه الجلسة.</p>
          <div className="flex flex-wrap gap-2">
            <Button tone="secondary" disabled={session.busy} onClick={() => void session.reveal()}>
              اكشف النموذج
            </Button>
            <Button disabled={session.busy} onClick={() => void session.next('not_scored')}>
              السؤال التالي
            </Button>
          </div>
        </div>
      ) : answered === null ? (
        <Button
          className="w-full"
          disabled={!session.canSubmit || session.busy}
          onClick={() => void session.submit()}
        >
          {session.busy ? 'جارٍ التصحيح…' : isWritten ? 'أرسل إجابتي' : 'تحقّق من الإجابة'}
        </Button>
      ) : (
        <AnsweredFeedback session={session} isWritten={isWritten} />
      )}

      {session.errorText && session.item ? <Alert tone="danger">{session.errorText}</Alert> : null}
    </section>
  )
}

function AnsweredFeedback({
  session,
  isWritten,
}: {
  session: LearningSession
  isWritten: boolean
}) {
  const result = session.submitted
  const revealed = session.revealed
  if (!result) return null

  return (
    <div className="space-y-4 rounded-control border-2 border-border bg-surface-tint/40 p-4">
      {isWritten ? (
        <p className="text-base font-semibold text-muted">
          قارن إجابتك بالنموذج، ثم حدّد تقييمك. لا يوجد تصحيح آلي للإجابات الكتابية.
        </p>
      ) : (
        <p className={`text-[17px] font-bold ${result.isCorrect ? 'text-success' : 'text-danger'}`}>
          {result.isCorrect ? 'إجابة صحيحة' : 'إجابتك غير صحيحة'}
        </p>
      )}

      {revealed?.modelAnswer ? (
        <div>
          <p className="mb-1 text-base font-semibold text-muted">الإجابة النموذجية</p>
          <p className="lesson-prose">
            <InlineFormattedText text={revealed.modelAnswer} />
          </p>
        </div>
      ) : null}

      {revealed?.explanation ? (
        <div>
          <p className="mb-1 text-base font-semibold text-muted">لماذا؟</p>
          <p className="text-[16px] leading-8">
            <InlineFormattedText text={revealed.explanation} />
          </p>
        </div>
      ) : null}

      {isWritten ? (
        <div className="space-y-2">
          <p className="text-base font-semibold text-muted">تقييمك لإجابتك</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['precise', 'دقيقة'],
                ['incomplete', 'ناقصة'],
                ['needs_review', 'تحتاج مراجعة'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                tone={revealed?.selfAssessment === value ? 'primary' : 'secondary'}
                disabled={session.busy}
                onClick={() => void session.assess(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          {revealed?.selfAssessment ? <Badge tone="success">سجّلنا تقييمك</Badge> : null}
        </div>
      ) : null}

      <Button
        className="w-full"
        disabled={session.busy}
        onClick={() => void session.next('not_scored')}
      >
        السؤال التالي
      </Button>
    </div>
  )
}
