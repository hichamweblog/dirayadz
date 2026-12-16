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
  editableStepIds?: ReadonlySet<string>
  onManageStep?: (step: StepSummary, index: number) => void
  disabled?: boolean
}

export function LessonElementStepper({
  steps,
  activeIndex,
  onSelectStep,
  editableStepIds,
  onManageStep,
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
        {steps.map((step, i) => {
          const isActive = i === activeIndex
          return (
            <li key={step.id}>
              <div className="flex items-stretch">
                <button
                  type="button"
                  disabled={disabled}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex min-h-12 min-w-0 flex-1 items-center gap-3 px-2 py-3 text-start transition ${
                    isActive
                      ? 'bg-primary text-on-primary hover:bg-primary-hover'
                      : 'text-text hover:bg-surface-soft hover:text-link'
                  }`}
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
                {editableStepIds?.has(step.id) && onManageStep ? (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`إدارة القسم: ${step.title}`}
                    title="إدارة القسم"
                    className="min-h-12 shrink-0 border-s-2 border-border px-2 text-[13px] font-bold text-link hover:bg-surface-soft disabled:opacity-50"
                    onClick={() => {
                      setOpen(false)
                      onManageStep(step, i)
                    }}
                  >
                    إدارة
                  </button>
                ) : null}
              </div>
            </li>
          )
        })}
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
