import { useEffect, useRef, useState } from 'react'
import { practiceAccuracy } from '#/features/access/logic/entitlement'
import { appErrorMessage } from '#/lib/errors'
import { readDraft, saveDraft } from '../logic/draft'
import { shufflePracticeChoices } from '../logic/practice-choices'
import {
  assessPracticeAttemptFn,
  type PracticeAssessment,
  type PracticeItemView,
  type SubmitPracticeResult,
  submitPracticeFn,
} from '../server/practice.fns'

export type RoundProps = {
  items: PracticeItemView[]
  scope: string
  unitId: string
  initialId: string | null
  stats: { attempts: number; correct: number; accuracy: number }
  onActiveItemChange?: (id: string | null) => void
}
export type Round = ReturnType<typeof usePracticeRound>
const empty = { answer: '', selected: [] as string[] }

export function usePracticeRound({
  items: initial,
  scope,
  initialId,
  stats,
  onActiveItemChange,
}: RoundProps) {
  const [items, setItems] = useState(initial)
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      initial.findIndex((i) => i.id === initialId),
    ),
  )
  const item = items[index]
  const [choices, setChoices] = useState(item?.choices ?? [])
  const [results, setResults] = useState(new Map<string, boolean | null>())
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<SubmitPracticeResult | null>(null)
  const [liveStats, setStats] = useState(stats)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef('')
  useEffect(() => {
    onActiveItemChange?.(item?.id ?? null)
  }, [item?.id, onActiveItemChange])
  useEffect(() => {
    if (!item) return
    // Shuffle after hydration so the server and first client render match.
    setChoices(shufflePracticeChoices(item.choices))
    const draft = readDraft(scope, item.id)
    key.current = draft?.key ?? crypto.randomUUID()
    setInput(
      draft
        ? {
            answer: draft.answer,
            selected: draft.selected.filter((id) => item.choices.some((c) => c.id === id)),
          }
        : empty,
    )
  }, [item, scope])
  function remember(next: typeof empty) {
    setInput(next)
    if (!saveDraft(scope, item.id, { ...next, key: key.current, previous: null }))
      setError('تعذّر حفظ المسودة. أبقِ الصفحة مفتوحة حتى الإرسال.')
  }
  function toggle(id: string) {
    const selected = input.selected
    remember({
      answer: '',
      selected:
        item.selectionMode === 'single'
          ? [id]
          : selected.includes(id)
            ? selected.filter((v) => v !== id)
            : [...selected, id],
    })
  }
  const canSubmit =
    item?.selectionMode === 'open' ? Boolean(input.answer.trim()) : input.selected.length > 0
  async function submit() {
    if (!item || busy || !canSubmit || result) return
    setBusy(true)
    setError(null)
    try {
      const response = await submitPracticeFn({
        data: {
          practiceId: item.id,
          choiceIds: input.selected,
          studentAnswer: input.answer,
          idempotencyKey: key.current,
        },
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      const saved = response.data
      setResult(saved)
      saveDraft(scope, item.id, null)
      setResults((current) => new Map(current).set(item.id, saved.isCorrect))
      if (!saved.alreadySubmitted && saved.isCorrect !== null)
        setStats((current) => {
          const attempts = current.attempts + 1,
            correct = current.correct + Number(saved.isCorrect)
          return { attempts, correct, accuracy: practiceAccuracy(correct, attempts) }
        })
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }
  async function assess(assessment: PracticeAssessment) {
    if (!result || busy || item.selectionMode !== 'open') return
    setBusy(true)
    setError(null)
    try {
      const response = await assessPracticeAttemptFn({
        data: { attemptId: result.attemptId, assessment },
      })
      if (response.ok) setResult({ ...result, selfAssessment: assessment })
      else setError(response.message)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }
  function move(to: number) {
    if (busy || to < 0) return
    setIndex(to)
    setInput(empty)
    setResult(null)
    setError(null)
  }
  function restart(ids?: string[]) {
    setItems(ids ? initial.filter((i) => ids.includes(i.id)) : initial)
    setResults(new Map())
    move(0)
  }
  return {
    items,
    index,
    item,
    results,
    result,
    liveStats,
    choices,
    input,
    busy,
    error,
    canSubmit,
    remember,
    toggle,
    submit,
    assess,
    restart,
    next: (target?: string) => move(target ? items.findIndex((i) => i.id === target) : index + 1),
    finish: () => move(items.length),
  }
}
