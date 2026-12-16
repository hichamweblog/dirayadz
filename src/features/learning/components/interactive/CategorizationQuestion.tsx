import { useMemo, useState } from 'react'
import {
  buildCategorizationAnswer,
  type CategorizationInteractionData,
  parseStudentInteractiveAnswer,
} from '../../logic/interactive-practice'

export function CategorizationQuestion({
  interaction,
  rawAnswer,
  disabled,
  expectedMapping,
  onChange,
}: {
  interaction: CategorizationInteractionData
  rawAnswer: string
  disabled: boolean
  expectedMapping?: Record<string, string>
  onChange: (nextRawAnswer: string) => void
}) {
  const assignments = useMemo(() => {
    const parsed = parseStudentInteractiveAnswer(rawAnswer)
    return parsed && 'assignments' in parsed ? { ...parsed.assignments } : {}
  }, [rawAnswer])

  const unplaced = interaction.items.filter((item) => !assignments[item.id])
  const [selectedItemId, setSelectedItemId] = useState<string | null>(() => unplaced[0]?.id ?? null)

  const activeItemId =
    selectedItemId && !assignments[selectedItemId] ? selectedItemId : (unplaced[0]?.id ?? null)

  function assignToCategory(categoryId: string) {
    if (disabled || !activeItemId) return
    const next = { ...assignments, [activeItemId]: categoryId }
    onChange(buildCategorizationAnswer(next))
    const nextUnplaced = interaction.items.find((item) => !next[item.id])
    setSelectedItemId(nextUnplaced?.id ?? null)
  }

  function clearItem(itemId: string) {
    if (disabled) return
    const next = { ...assignments }
    delete next[itemId]
    onChange(buildCategorizationAnswer(next))
    setSelectedItemId(itemId)
  }

  return (
    <div className="@container space-y-4">
      <p className="text-base font-semibold text-muted">
        اختر العبارة ثم اضغط على الصندوق المناسب لها (أو اضغط عليها داخل الصندوق لإرجاعها).
      </p>

      {unplaced.length > 0 ? (
        <div className="space-y-2 rounded-card border-2 border-border bg-surface-soft/50 p-3.5">
          <p className="text-[14px] font-bold text-secondary">
            عبارات بانتظار التصنيف ({unplaced.length}):
          </p>
          <div className="flex flex-wrap gap-2">
            {unplaced.map((item) => {
              const selected = activeItemId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => setSelectedItemId(item.id)}
                  className={`min-h-12 rounded-control border-2 px-3.5 py-2 text-start text-[16px] font-bold transition ${
                    selected
                      ? 'border-primary bg-primary text-on-primary shadow-hard-sm'
                      : 'border-text bg-surface text-text hover:bg-surface-soft'
                  }`}
                >
                  {item.text}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 @xl:grid-cols-2">
        {interaction.categories.map((category) => {
          const placed = interaction.items.filter((item) => assignments[item.id] === category.id)
          const canDropHere = !disabled && activeItemId !== null
          return (
            <div
              key={category.id}
              className="flex flex-col gap-2.5 rounded-card border-2 border-text bg-surface p-3.5 shadow-hard-sm"
            >
              <button
                type="button"
                disabled={!canDropHere}
                onClick={() => assignToCategory(category.id)}
                className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-control border-2 px-3 py-2 text-start font-heading text-[16px] font-extrabold transition ${
                  canDropHere
                    ? 'border-primary bg-surface-soft text-primary hover:bg-primary hover:text-on-primary'
                    : 'border-border bg-surface-tint text-text'
                }`}
              >
                <span>{category.label}</span>
                {canDropHere ? (
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[12px] font-bold text-primary">
                    صنّف هنا ↓
                  </span>
                ) : (
                  <span className="text-[13px] font-bold text-muted tabular">{placed.length}</span>
                )}
              </button>

              {placed.length > 0 ? (
                <div className="space-y-1.5">
                  {placed.map((item) => {
                    const expectedCat = expectedMapping?.[item.id]
                    const isGraded = Boolean(expectedCat)
                    const isCorrect = isGraded && expectedCat === category.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => clearItem(item.id)}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-control border-2 px-3 py-1.5 text-start text-[15px] font-semibold ${
                          isGraded
                            ? isCorrect
                              ? 'border-success bg-success-soft text-success'
                              : 'border-danger bg-danger-soft text-danger'
                            : 'border-text bg-accent-yellow/40 text-text hover:bg-surface-tint'
                        }`}
                      >
                        <span>{item.text}</span>
                        {!disabled ? (
                          <span aria-hidden="true" className="text-muted">
                            ✕
                          </span>
                        ) : isGraded ? (
                          <span aria-hidden="true">{isCorrect ? '✓' : '✕'}</span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="py-2 text-center text-[14px] text-muted">لا توجد عبارات هنا بعد</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
