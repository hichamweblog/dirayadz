import { useMemo, useState } from 'react'
import {
  buildWordBankAnswer,
  parseStudentInteractiveAnswer,
  type WordBankInteractionData,
} from '../../logic/interactive-practice'
import { InlineFormattedText } from '../lesson/BookSegments'

export function WordBankQuestion({
  interaction,
  rawAnswer,
  disabled,
  expectedBlanks,
  onChange,
}: {
  interaction: WordBankInteractionData
  rawAnswer: string
  disabled: boolean
  expectedBlanks?: readonly string[]
  onChange: (nextRawAnswer: string) => void
}) {
  const initialBlanks = useMemo(() => {
    const parsed = parseStudentInteractiveAnswer(rawAnswer)
    const arr = Array.from({ length: interaction.blanksCount }, (_, idx) =>
      parsed && 'blanks' in parsed ? (parsed.blanks[idx] ?? '') : '',
    )
    return arr
  }, [interaction.blanksCount, rawAnswer])

  const [activeSlot, setActiveSlot] = useState<number>(() => {
    const firstEmpty = initialBlanks.findIndex((b) => !b.trim())
    return Math.max(firstEmpty, 0)
  })

  const usedWords = new Map<string, number>()
  for (const w of initialBlanks) {
    if (w) usedWords.set(w, (usedWords.get(w) ?? 0) + 1)
  }

  function updateSlot(slotIdx: number, word: string) {
    if (disabled) return
    const next = [...initialBlanks]
    next[slotIdx] = word
    onChange(buildWordBankAnswer(next))
    if (word) {
      const nextEmpty = next.findIndex((b, idx) => idx > slotIdx && !b.trim())
      const anyEmpty = nextEmpty >= 0 ? nextEmpty : next.findIndex((b) => !b.trim())
      if (anyEmpty >= 0) setActiveSlot(anyEmpty)
    } else {
      setActiveSlot(slotIdx)
    }
  }

  function tapBankWord(word: string) {
    if (disabled) return
    const targetIdx =
      initialBlanks[activeSlot]?.trim() === ''
        ? activeSlot
        : initialBlanks.findIndex((b) => b.trim() === '')
    const resolvedIdx = targetIdx >= 0 ? targetIdx : activeSlot
    updateSlot(resolvedIdx, word)
  }

  const templateSegments = useMemo(() => {
    if (!interaction.template) return []
    const rawParts = interaction.template.split(/(\{\{blank\}\}|___+)/g).filter(Boolean)
    const segments: Array<
      { key: string; kind: 'blank'; slotIdx: number } | { key: string; kind: 'text'; text: string }
    > = []
    let blankCursor = 0
    let textCursor = 0
    for (const part of rawParts) {
      if (part === '{{blank}}' || /^___+$/.test(part)) {
        if (blankCursor < interaction.blanksCount) {
          segments.push({ key: `wb-blank-${blankCursor}`, kind: 'blank', slotIdx: blankCursor })
          blankCursor += 1
        }
      } else {
        segments.push({ key: `wb-text-${textCursor}`, kind: 'text', text: part })
        textCursor += 1
      }
    }
    return segments
  }, [interaction.blanksCount, interaction.template])

  const slotEntries = initialBlanks.map((chosen, slotIdx) => ({
    key: `wb-slot-${slotIdx + 1}`,
    slotIdx,
    chosen,
  }))

  return (
    <div className="space-y-4">
      <p className="text-base font-semibold text-muted">
        اضغط على الكلمة المناسبة من البنك لملء كل فراغ بالترتيب (اضغط على الفراغ المعبأ لإزالته).
      </p>

      {templateSegments.length > 0 ? (
        <div className="rounded-control border-2 border-border bg-surface p-4 text-[19px] leading-[2.3] text-text">
          {templateSegments.map((segment) => {
            if (segment.kind === 'blank') {
              const slotIdx = segment.slotIdx
              const chosen = initialBlanks[slotIdx] ?? ''
              const expected = expectedBlanks?.[slotIdx]
              const isGraded = Boolean(expected)
              const isCorrect = isGraded && chosen.trim() === expected?.trim()
              return (
                <button
                  key={segment.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => (chosen ? updateSlot(slotIdx, '') : setActiveSlot(slotIdx))}
                  aria-label={`الفراغ ${slotIdx + 1}: ${chosen || 'فارغ'}`}
                  className={`mx-1 inline-flex min-h-11 min-w-[96px] items-center justify-center rounded-control border-2 px-3 py-1 text-[17px] font-bold align-middle transition ${
                    isGraded
                      ? isCorrect
                        ? 'border-success bg-success-soft text-success'
                        : 'border-danger bg-danger-soft text-danger'
                      : activeSlot === slotIdx
                        ? 'border-primary bg-surface-soft text-primary shadow-hard-sm'
                        : chosen
                          ? 'border-text bg-accent-yellow text-text'
                          : 'border-dashed border-border bg-surface-tint text-muted'
                  }`}
                >
                  {chosen || `(${slotIdx + 1}) اختر كلمة`}
                </button>
              )
            }
            return (
              <span key={segment.key}>
                <InlineFormattedText text={segment.text} />
              </span>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {slotEntries.map(({ key, slotIdx, chosen }) => {
            const expected = expectedBlanks?.[slotIdx]
            const isGraded = Boolean(expected)
            const isCorrect = isGraded && chosen.trim() === expected?.trim()
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => (chosen ? updateSlot(slotIdx, '') : setActiveSlot(slotIdx))}
                className={`flex min-h-12 items-center gap-2 rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
                  isGraded
                    ? isCorrect
                      ? 'border-success bg-success-soft text-success'
                      : 'border-danger bg-danger-soft text-danger'
                    : activeSlot === slotIdx
                      ? 'border-primary bg-surface-soft text-primary shadow-hard-sm'
                      : chosen
                        ? 'border-text bg-accent-yellow text-text'
                        : 'border-dashed border-border bg-surface-tint text-muted'
                }`}
              >
                <span className="text-[13px] opacity-75">فراغ {slotIdx + 1}:</span>
                <span>{chosen || 'اختر كلمة'}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-[14px] font-bold text-secondary">بنك الكلمات:</p>
        <div className="flex flex-wrap gap-2">
          {interaction.bank.map((word) => {
            const totalInBank = interaction.bank.filter((w) => w === word).length
            const countUsed = usedWords.get(word) ?? 0
            const exhausted = countUsed >= totalInBank
            return (
              <button
                key={word}
                type="button"
                disabled={disabled || exhausted}
                onClick={() => tapBankWord(word)}
                className={`min-h-12 rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
                  exhausted
                    ? 'border-border-soft bg-surface-tint text-muted opacity-45'
                    : 'border-text bg-surface text-text shadow-hard-sm hover:-translate-y-0.5 hover:bg-surface-soft'
                }`}
              >
                {word}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
