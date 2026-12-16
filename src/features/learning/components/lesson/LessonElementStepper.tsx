import { useState } from 'react'
import { Sheet } from '#/components/ui/Sheet'

export type StepSummary = { id: string; title: string; isDone: boolean }

type Props = {
  unitTitle: string
  objective: string | null
  officialUnitNumbers: number[]
  steps: StepSummary[]
  activeIndex: number
  onSelectStep: (index: number) => void
  disabled?: boolean
}

export function LessonElementStepper({
  steps,
  activeIndex,
  onSelectStep,
  disabled,
  objective,
}: Props) {
  const [open, setOpen] = useState(false)
  const contents = (
    <nav aria-label="فهرس الدرس" className="text-base">
      {objective && (
        <p className="mb-4 rounded-control border-2 border-text bg-accent-yellow p-3 text-text">
          <strong className="block">هدف الوحدة</strong>
          {objective}
        </p>
      )}
      <ol className="divide-y-2 divide-border">
        {steps.map((step, i) => (
          <li key={step.id}>
            <button
              type="button"
              disabled={disabled}
              aria-current={i === activeIndex ? 'step' : undefined}
              className="flex min-h-12 w-full items-center gap-3 px-2 py-3 text-start hover:bg-surface-soft aria-[current=step]:bg-primary aria-[current=step]:text-on-primary"
              onClick={() => {
                setOpen(false)
                onSelectStep(i)
              }}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-control border-2 border-current text-[15px] font-bold tabular">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="flex-1">{step.title}</span>
              {step.isDone && (
                <span className="text-current">
                  ✓<span className="sr-only">تمت القراءة</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
  return (
    <div className="min-w-0 @4xl:sticky @4xl:top-36">
      <div className="hidden @4xl:block @4xl:max-h-[calc(100dvh-10rem)] @4xl:overflow-auto">
        <p className="mb-4 border-s-4 border-accent-yellow ps-3 font-heading text-xl font-bold">
          فهرس الدرس
        </p>
        {contents}
      </div>
      <button
        className="flex min-h-12 w-full items-center justify-between border-y-2 border-border text-base font-semibold text-link @4xl:hidden"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span>
          فهرس الدرس <span aria-hidden="true">⌄</span>
        </span>
        <span className="text-muted">
          {activeIndex + 1} من {steps.length}
        </span>
      </button>
      {open && (
        <Sheet title="فهرس الدرس" onDismiss={() => setOpen(false)}>
          {contents}
        </Sheet>
      )}
    </div>
  )
}
