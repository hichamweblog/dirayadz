import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  inputClass,
  ProgressBar,
  SectionTitle,
} from '#/components/ui/primitives'
import { type Round, type RoundProps, usePracticeRound } from '../hooks/use-practice-round'
import { roundSummary } from '../logic/path'
import { Attribution } from './Attribution'
import { InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'
import { PracticeFeedback } from './PracticeFeedback'

function PracticeInput({ round: r }: { round: Round }) {
  const disabled = r.busy || !!r.result
  if (r.item.selectionMode === 'open')
    return (
      <label className="block">
        إجابتك
        <textarea
          value={r.input.answer}
          onChange={(e) => r.remember({ answer: e.target.value, selected: [] })}
          rows={5}
          maxLength={4000}
          disabled={disabled}
          placeholder="اكتب إجابتك قبل الاطلاع على النموذج."
          className={`${inputClass} leading-8 disabled:bg-surface-soft`}
        />
      </label>
    )
  return (
    <fieldset className="min-w-0 space-y-2" disabled={disabled}>
      <legend className="mb-2 text-base text-muted">
        {r.item.selectionMode === 'multiple' ? 'اختر كل الإجابات الصحيحة' : 'اختر إجابة واحدة'}
      </legend>
      {r.choices.map((choice, i) => {
        const selected = r.input.selected.includes(choice.id)
        const correct = r.result?.correctChoiceIds.includes(choice.id)
        const wrong = !!r.result && selected && !correct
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
            onClick={() => r.toggle(choice.id)}
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-control border-2 border-current text-base font-bold"
              aria-hidden="true"
            >
              {correct ? '✓' : wrong ? '✕' : i + 1}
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
  )
}

function RoundSummary({ round: r, unitId }: { round: Round; unitId: string }) {
  const { correct, wrong, open } = roundSummary(r.results)
  return (
    <Card className="mx-auto max-w-[720px] space-y-4 text-center">
      <h2 className="text-2xl">أنهيت جولة التدريب</h2>
      <p>الأسئلة التي حاولتها: {r.results.size} · حسب آخر إجابة لكل سؤال</p>
      <p>
        {correct} صحيحة · {wrong.length} خاطئة · {open} كتابية للتقييم الذاتي
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {wrong.length ? (
          <Button onClick={() => r.restart(wrong)}>أعد محاولة أخطائك</Button>
        ) : (
          <Link
            className="inline-flex min-h-12 items-center text-link underline"
            to="/units/$unitId"
            params={{ unitId }}
            search={{ tab: 'exam' }}
          >
            تدرّب للبكالوريا ←
          </Link>
        )}
        <Button tone="ghost" onClick={() => r.restart()}>
          إعادة التدريب من البداية
        </Button>
      </div>
    </Card>
  )
}

export function PracticeRunner(props: RoundProps) {
  const r = usePracticeRound(props)
  const { item, items, liveStats } = r
  const previous = useRef(item?.id)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (previous.current !== item?.id) {
      previous.current = item?.id
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'start' })
    }
  }, [item?.id])
  if (!items.length)
    return (
      <EmptyState
        title="لا توجد تمارين متاحة"
        description="لم تُضف أسئلة لهذه الوحدة بعد، أو أنها ما زالت قيد المراجعة."
      />
    )
  if (!item) return <RoundSummary round={r} unitId={props.unitId} />
  return (
    <div className="mx-auto max-w-[1080px] gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <SectionTitle
          title="طبّق ما تعلّمته"
          hint={
            liveStats.attempts
              ? `دقّة الاختيار في الوحدة: ${liveStats.accuracy}% من ${liveStats.attempts} إجابة.`
              : 'أجب أولًا، ثم راجع التصحيح.'
          }
          action={
            <Badge>
              {r.index + 1} / {items.length}
            </Badge>
          }
        />
        <section className="space-y-5 border-t-2 border-border pt-5">
          <h3 className="text-xl text-secondary" tabIndex={-1} ref={heading}>
            السؤال {r.index + 1}
          </h3>
          <Attribution format={item.selectionMode} source={item.source} draft={item.draft} />
          {item.sourceText && !item.prompt.includes(item.sourceText.body) ? (
            <ScripturalSourceCard source={item.sourceText} />
          ) : null}
          <p className="lesson-prose">
            <InlineFormattedText text={item.prompt} />
          </p>
          <PracticeInput round={r} />
          {r.result ? (
            <PracticeFeedback round={r} />
          ) : (
            <Button
              className="w-full"
              disabled={!r.canSubmit || r.busy}
              onClick={() => void r.submit()}
            >
              {r.busy
                ? 'جارٍ التصحيح…'
                : item.selectionMode === 'open'
                  ? 'أرسل إجابتي'
                  : 'تحقّق من الإجابة'}
            </Button>
          )}
          {r.error ? <Alert tone="danger">{r.error}</Alert> : null}
        </section>
      </div>
      <aside className="mt-4 lg:mt-0">
        <Card>
          <SectionTitle title="تقدّم الجولة" />
          <ProgressBar
            value={(100 * r.results.size) / items.length}
            label={`حاولت ${r.results.size} من ${items.length} أسئلة`}
          />
        </Card>
      </aside>
    </div>
  )
}
