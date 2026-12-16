import { Button, Field, inputClass } from '#/components/ui/primitives'
import {
  type CategorizationInteractionData,
  type MatchingInteractionData,
  parseAnswerSpec,
  parseInteractionData,
  type WordBankInteractionData,
} from '#/features/learning/logic/interactive-practice'
import { type FormState, field } from './form-state'

function defaultWordBank(): WordBankInteractionData {
  return {
    mode: 'word_bank',
    blanksCount: 1,
    bank: ['المصطلح الصحيح', 'مصطلح مموّه'],
    template: 'اكتب العبارة مع {{blank}} هنا.',
  }
}

function defaultCategorization(): CategorizationInteractionData {
  return {
    mode: 'categorization',
    categories: [
      { id: 'c1', label: 'التصنيف الأول' },
      { id: 'c2', label: 'التصنيف الثاني' },
    ],
    items: [
      { id: 'i1', text: 'عنصر 1' },
      { id: 'i2', text: 'عنصر 2' },
    ],
  }
}

function defaultMatching(): MatchingInteractionData {
  return {
    mode: 'matching',
    left: [
      { id: 'l1', text: 'المعطى 1' },
      { id: 'l2', text: 'المعطى 2' },
    ],
    right: [
      { id: 'r1', text: 'المطابق 1' },
      { id: 'r2', text: 'المطابق 2' },
    ],
  }
}

export function InteractivePracticeFormFields({
  mode,
  values,
  setValues,
}: {
  mode: 'word_bank' | 'categorization' | 'matching'
  values: FormState
  setValues: (next: FormState) => void
}) {
  const inter = parseInteractionData(field(values, 'interactionData'), mode)
  const spec = parseAnswerSpec(field(values, 'answerSpec'))

  if (mode === 'word_bank') {
    const wb = inter?.mode === 'word_bank' ? inter : defaultWordBank()
    const blanks = spec && 'blanks' in spec ? spec.blanks : ['']
    return (
      <div className="space-y-3 rounded-control border-2 border-border bg-surface-soft/50 p-3.5">
        <Field label="نص العبارة (استعمل {{blank}} لموضع كل فراغ)">
          <textarea
            className={`${inputClass} min-h-20`}
            value={wb.template ?? ''}
            onChange={(e) =>
              setValues({
                ...values,
                interactionData: { ...wb, template: e.target.value || undefined },
              })
            }
          />
        </Field>
        <Field label="الكلمات الصحيحة للفراغات بالترتيب (كلمة في كل سطر)">
          <textarea
            className={`${inputClass} min-h-20`}
            value={blanks.join('\n')}
            onChange={(e) => {
              const nextBlanks = e.target.value.split('\n').map((s) => s.trim())
              const clean = nextBlanks.filter(Boolean)
              const bankSet = Array.from(new Set([...clean, ...wb.bank]))
              setValues({
                ...values,
                interactionData: {
                  ...wb,
                  blanksCount: Math.max(1, clean.length),
                  bank: bankSet,
                },
                answerSpec: { blanks: clean },
              })
            }}
          />
        </Field>
        <Field label="جميع كلمات البنك (الصحيحة + المموّهات، كلمة في كل سطر)">
          <textarea
            className={`${inputClass} min-h-24`}
            value={wb.bank.join('\n')}
            onChange={(e) => {
              const bank = e.target.value
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
              setValues({
                ...values,
                interactionData: { ...wb, bank },
              })
            }}
          />
        </Field>
      </div>
    )
  }

  if (mode === 'categorization') {
    const cat = inter?.mode === 'categorization' ? inter : defaultCategorization()
    const mapping = spec && 'mapping' in spec ? spec.mapping : {}
    return (
      <div className="space-y-3 rounded-control border-2 border-border bg-surface-soft/50 p-3.5">
        <Field label="أسماء الصناديق (صندوق في كل سطر)">
          <textarea
            className={`${inputClass} min-h-20`}
            value={cat.categories.map((c) => c.label).join('\n')}
            onChange={(e) => {
              const labels = e.target.value
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
              const categories = labels.map((label, i) => ({
                id: cat.categories[i]?.id ?? `c${i + 1}`,
                label,
              }))
              setValues({ ...values, interactionData: { ...cat, categories } })
            }}
          />
        </Field>
        <div className="space-y-2">
          <p className="text-[14px] font-bold text-secondary">العناصر وتصنيفها الصحيح:</p>
          {cat.items.map((item, idx) => (
            <div key={item.id} className="grid gap-2 sm:grid-cols-[1fr_180px]">
              <input
                className={inputClass}
                value={item.text}
                onChange={(e) => {
                  const items = cat.items.map((it, i) =>
                    i === idx ? { ...it, text: e.target.value } : it,
                  )
                  setValues({ ...values, interactionData: { ...cat, items } })
                }}
              />
              <select
                className={inputClass}
                value={mapping[item.id] ?? ''}
                onChange={(e) =>
                  setValues({
                    ...values,
                    answerSpec: { mapping: { ...mapping, [item.id]: e.target.value } },
                  })
                }
              >
                <option value="">اختر التصنيف…</option>
                {cat.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            tone="secondary"
            onClick={() => {
              const id = `i${cat.items.length + 1}`
              setValues({
                ...values,
                interactionData: { ...cat, items: [...cat.items, { id, text: 'عنصر جديد' }] },
                answerSpec: {
                  mapping: { ...mapping, [id]: cat.categories[0]?.id ?? 'c1' },
                },
              })
            }}
          >
            + إضافة عنصر للتصنيف
          </Button>
        </div>
      </div>
    )
  }

  const m = inter?.mode === 'matching' ? inter : defaultMatching()
  const pairs = spec && 'pairs' in spec ? spec.pairs : {}
  return (
    <div className="space-y-3 rounded-control border-2 border-border bg-surface-soft/50 p-3.5">
      <p className="text-[14px] font-bold text-secondary">أزواج الربط والمطابقة:</p>
      {m.left.map((leftItem, idx) => {
        const linkedId = pairs[leftItem.id] ?? `r${idx + 1}`
        const rightIdx = Math.max(
          0,
          m.right.findIndex((r) => r.id === linkedId),
        )
        const rightText = m.right[rightIdx]?.text ?? ''
        return (
          <div key={leftItem.id} className="grid gap-2 sm:grid-cols-2">
            <input
              className={inputClass}
              value={leftItem.text}
              placeholder="العنصر الأول"
              onChange={(e) => {
                const left = m.left.map((l, i) => (i === idx ? { ...l, text: e.target.value } : l))
                setValues({ ...values, interactionData: { ...m, left } })
              }}
            />
            <input
              className={inputClass}
              value={rightText}
              placeholder="المطابق له"
              onChange={(e) => {
                const targetId = m.right[rightIdx]?.id ?? `r${idx + 1}`
                const right = m.right.some((r) => r.id === targetId)
                  ? m.right.map((r) => (r.id === targetId ? { ...r, text: e.target.value } : r))
                  : [...m.right, { id: targetId, text: e.target.value }]
                setValues({
                  ...values,
                  interactionData: { ...m, right },
                  answerSpec: { pairs: { ...pairs, [leftItem.id]: targetId } },
                })
              }}
            />
          </div>
        )
      })}
      <Button
        type="button"
        size="sm"
        tone="secondary"
        onClick={() => {
          const n = m.left.length + 1
          const lid = `l${n}`
          const rid = `r${n}`
          setValues({
            ...values,
            interactionData: {
              ...m,
              left: [...m.left, { id: lid, text: `معطى ${n}` }],
              right: [...m.right, { id: rid, text: `مطابق ${n}` }],
            },
            answerSpec: { pairs: { ...pairs, [lid]: rid } },
          })
        }}
      >
        + إضافة زوج جديد
      </Button>
    </div>
  )
}
