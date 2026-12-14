import { CheckIcon } from '#/components/layout/icons'
import { Card, ProgressBar } from '#/components/ui/primitives'

export type StepSummary = {
  id: string
  title: string
  isDone: boolean
}

export function LessonElementStepper({
  unitTitle,
  objective,
  officialUnitNumbers,
  steps,
  activeIndex,
  onSelectStep,
}: {
  unitTitle: string
  objective: string | null
  officialUnitNumbers: number[]
  steps: StepSummary[]
  activeIndex: number
  onSelectStep: (index: number) => void
}) {
  const completedCount = steps.filter((step) => step.isDone).length
  const pct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0

  return (
    <div className="space-y-4">
      <Card className="space-y-3 border-primary/25 bg-surface-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] font-semibold">
          <span className="text-secondary">
            كتاب دِراية المساعد · السنة الثالثة ثانوي — جميع الشعب
          </span>
          <span className="rounded-full bg-surface px-3 py-0.5 text-primary">
            01 افهم · 02 حلّل · 03 طبّق
          </span>
        </div>
        <h2 className="text-[22px] leading-8 text-text">{unitTitle}</h2>
        {officialUnitNumbers.length > 0 ? (
          <p className="text-[15px] text-muted">
            موافق للتدرج الرسمي (الوحدة الوزارية: {officialUnitNumbers.join('، ')})
          </p>
        ) : null}
        {objective ? (
          <div className="rounded-[8px] border border-border bg-surface px-3.5 py-2.5 text-[17px] leading-8 text-text">
            <span className="font-bold text-primary">هدف الوحدة: </span>
            {objective}
          </div>
        ) : null}
        <ProgressBar
          value={pct}
          label={`تقدّم دراسة العناصر (${completedCount} من ${steps.length})`}
        />
      </Card>

      {steps.length > 1 ? (
        <nav aria-label="فهرس عناصر الدرس" className="space-y-2">
          <p className="text-[15px] font-semibold text-muted">
            عناصر الوحدة (اقرأ كل عنصر على حدة ثم ضع علامة الفهم للمرور للتالي):
          </p>
          <ol className="grid gap-2 sm:grid-cols-2">
            {steps.map((step, index) => {
              const isCurrent = index === activeIndex
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => onSelectStep(index)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`flex min-h-[52px] w-full items-center gap-2.5 rounded-[10px] border-2 px-3 py-2 text-start text-[16px] font-semibold transition-colors ${
                      isCurrent
                        ? 'border-primary bg-surface-soft text-primary'
                        : step.isDone
                          ? 'border-success/40 bg-success-soft/50 text-text'
                          : 'border-border bg-surface text-text hover:bg-surface-soft/50'
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold tabular ${
                        step.isDone
                          ? 'bg-success text-on-primary'
                          : isCurrent
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-soft text-muted'
                      }`}
                    >
                      {step.isDone ? <CheckIcon className="h-4 w-4" /> : index + 1}
                    </span>
                    <span className="line-clamp-2 flex-1 leading-6">{step.title}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      ) : null}
    </div>
  )
}
