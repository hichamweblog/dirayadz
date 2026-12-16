import { useMemo, useState } from 'react'
import {
  buildMatchingAnswer,
  type MatchingInteractionData,
  parseStudentInteractiveAnswer,
} from '../../logic/interactive-practice'

export function MatchingQuestion({
  interaction,
  rawAnswer,
  disabled,
  expectedPairs,
  onChange,
}: {
  interaction: MatchingInteractionData
  rawAnswer: string
  disabled: boolean
  expectedPairs?: Record<string, string>
  onChange: (nextRawAnswer: string) => void
}) {
  const pairs = useMemo(() => {
    const parsed = parseStudentInteractiveAnswer(rawAnswer)
    return parsed && 'pairs' in parsed ? { ...parsed.pairs } : {}
  }, [rawAnswer])

  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(
    () => interaction.left[0]?.id ?? null,
  )

  const rightLabelById = new Map(interaction.right.map((r) => [r.id, r.text]))
  const leftIndexById = new Map(interaction.left.map((l, idx) => [l.id, idx + 1]))

  function selectLeft(leftId: string) {
    if (disabled) return
    setSelectedLeftId(leftId)
  }

  function matchWithRight(rightId: string) {
    if (disabled || !selectedLeftId) return
    const next = { ...pairs, [selectedLeftId]: rightId }
    onChange(buildMatchingAnswer(next))
    const nextUnpaired = interaction.left.find((l) => l.id !== selectedLeftId && !next[l.id])
    if (nextUnpaired) setSelectedLeftId(nextUnpaired.id)
  }

  function clearPair(leftId: string) {
    if (disabled) return
    const next = { ...pairs }
    delete next[leftId]
    onChange(buildMatchingAnswer(next))
    setSelectedLeftId(leftId)
  }

  return (
    <div className="@container space-y-4">
      <p className="text-base font-semibold text-muted">
        اختر عنصراً من القائمة الأولى ثم اضغط على ما يوافقه من القائمة المقابلة للربط بينهما.
      </p>

      <div className="grid gap-4 @xl:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[14px] font-bold text-secondary">القائمة الأولى</p>
          {interaction.left.map((leftItem, idx) => {
            const pairedRightId = pairs[leftItem.id]
            const expectedRightId = expectedPairs?.[leftItem.id]
            const isGraded = Boolean(expectedRightId)
            const isCorrect = isGraded && pairedRightId === expectedRightId
            const isSelected = !disabled && selectedLeftId === leftItem.id
            return (
              <div key={leftItem.id} className="space-y-1">
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={isSelected}
                  onClick={() => selectLeft(leftItem.id)}
                  className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-control border-2 px-3 py-2 text-start text-[16px] font-semibold transition ${
                    isGraded
                      ? isCorrect
                        ? 'border-success bg-success-soft text-success'
                        : 'border-danger bg-danger-soft text-danger'
                      : isSelected
                        ? 'border-primary bg-surface-soft text-primary shadow-hard-sm'
                        : pairedRightId
                          ? 'border-text bg-accent-yellow/35 text-text'
                          : 'border-control-border bg-surface text-text hover:border-primary'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-current text-[14px] font-extrabold">
                      {idx + 1}
                    </span>
                    <span>{leftItem.text}</span>
                  </span>
                </button>
                {pairedRightId ? (
                  <div className="flex items-center justify-between gap-2 rounded-control border border-border-soft bg-surface-tint px-3 py-1 text-[14px]">
                    <span className="font-semibold text-text">
                      ↔ {rightLabelById.get(pairedRightId) ?? pairedRightId}
                    </span>
                    {!disabled ? (
                      <button
                        type="button"
                        onClick={() => clearPair(leftItem.id)}
                        className="font-bold text-danger underline"
                      >
                        تغيير
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>

        <div className="space-y-2">
          <p className="text-[14px] font-bold text-secondary">العناصر المقابلة</p>
          {interaction.right.map((rightItem) => {
            const linkedNumbers = interaction.left
              .filter((l) => pairs[l.id] === rightItem.id)
              .map((l) => leftIndexById.get(l.id))
              .filter((n): n is number => n !== undefined)
            const canAssign = !disabled && selectedLeftId !== null
            return (
              <button
                key={rightItem.id}
                type="button"
                disabled={!canAssign}
                onClick={() => matchWithRight(rightItem.id)}
                className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-control border-2 px-3 py-2 text-start text-[16px] font-semibold transition ${
                  linkedNumbers.length > 0
                    ? 'border-text bg-surface-soft text-primary'
                    : canAssign
                      ? 'border-control-border bg-surface text-text hover:border-primary hover:shadow-hard-sm'
                      : 'border-border-soft bg-surface-tint text-muted'
                }`}
              >
                <span>{rightItem.text}</span>
                {linkedNumbers.length > 0 ? (
                  <span className="shrink-0 rounded-full border-2 border-text bg-accent-yellow px-2.5 py-0.5 text-[13px] font-extrabold text-text">
                    مطابق لـ {linkedNumbers.join('، ')}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
