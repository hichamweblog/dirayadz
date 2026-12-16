import { z } from 'zod'

export const ALL_SELECTION_MODES = [
  'single',
  'multiple',
  'true_false',
  'word_bank',
  'categorization',
  'matching',
  'fill_blank',
  'open',
] as const

export type PracticeSelectionMode = (typeof ALL_SELECTION_MODES)[number]

export const INTERACTIVE_SELECTION_MODES = ['word_bank', 'categorization', 'matching'] as const

export type InteractiveSelectionMode = (typeof INTERACTIVE_SELECTION_MODES)[number]

export const CHOICE_SELECTION_MODES = ['single', 'multiple', 'true_false'] as const

export const SELECTION_MODE_LABELS: Record<PracticeSelectionMode, string> = {
  single: 'اختيار من متعدد (إجابة واحدة)',
  multiple: 'اختيار كل ما هو صحيح',
  true_false: 'صواب أم خطأ',
  word_bank: 'أكمل الفراغات (بنك الكلمات)',
  categorization: 'التصنيف والفرز',
  matching: 'الربط والمطابقة',
  fill_blank: 'أكمل الفراغ (كتابة)',
  open: 'سؤال مختصر (تصحيح ذاتي)',
}

const labeledNodeSchema = z.object({
  id: z.string().trim().min(1).max(32),
  label: z.string().trim().min(1).max(160),
})

const textNodeSchema = z.object({
  id: z.string().trim().min(1).max(32),
  text: z.string().trim().min(1).max(400),
})

export const wordBankInteractionSchema = z.object({
  mode: z.literal('word_bank'),
  blanksCount: z.number().int().min(1).max(12),
  bank: z.array(z.string().trim().min(1).max(120)).min(2).max(24),
  /** اختياري: نص مفصول على شكل فقرة تحتوي على {{blank}} أو ___ */
  template: z.string().trim().min(1).max(1500).optional(),
})

export const categorizationInteractionSchema = z.object({
  mode: z.literal('categorization'),
  categories: z.array(labeledNodeSchema).min(2).max(6),
  items: z.array(textNodeSchema).min(2).max(16),
})

export const matchingInteractionSchema = z.object({
  mode: z.literal('matching'),
  left: z.array(textNodeSchema).min(2).max(10),
  right: z.array(textNodeSchema).min(2).max(12),
})

export const practiceInteractionDataSchema = z.discriminatedUnion('mode', [
  wordBankInteractionSchema,
  categorizationInteractionSchema,
  matchingInteractionSchema,
])

export type WordBankInteractionData = z.infer<typeof wordBankInteractionSchema>
export type CategorizationInteractionData = z.infer<typeof categorizationInteractionSchema>
export type MatchingInteractionData = z.infer<typeof matchingInteractionSchema>
export type PracticeInteractionData = z.infer<typeof practiceInteractionDataSchema>

export const wordBankSpecSchema = z.object({
  blanks: z.array(z.string().trim().min(1).max(120)).min(1).max(12),
})

export const categorizationSpecSchema = z.object({
  mapping: z.record(z.string().trim().min(1).max(32), z.string().trim().min(1).max(32)),
})

export const matchingSpecSchema = z.object({
  pairs: z.record(z.string().trim().min(1).max(32), z.string().trim().min(1).max(32)),
})

export const practiceAnswerSpecSchema = z.union([
  wordBankSpecSchema,
  categorizationSpecSchema,
  matchingSpecSchema,
])

export type PracticeAnswerSpec = z.infer<typeof practiceAnswerSpecSchema>

export function isInteractiveMode(mode: string): mode is InteractiveSelectionMode {
  return mode === 'word_bank' || mode === 'categorization' || mode === 'matching'
}

export function isChoiceMode(mode: string): mode is 'single' | 'multiple' | 'true_false' {
  return mode === 'single' || mode === 'multiple' || mode === 'true_false'
}

export function parseInteractionData(
  raw: unknown,
  expectedMode?: string,
): PracticeInteractionData | null {
  const parsed = practiceInteractionDataSchema.safeParse(raw)
  if (!parsed.success) return null
  if (expectedMode && parsed.data.mode !== expectedMode) return null
  return parsed.data
}

export function parseAnswerSpec(raw: unknown): PracticeAnswerSpec | null {
  const parsed = practiceAnswerSpecSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

function hasUniqueIds(nodes: readonly { id: string }[]): boolean {
  return new Set(nodes.map((n) => n.id)).size === nodes.length
}

/**
 * التحقق المتطابق بين بنية التفاعل ومفتاح التصحيح قبل الحفظ أو النشر.
 */
export function isValidInteractivePair(
  mode: string,
  rawInteraction: unknown,
  rawSpec: unknown,
): boolean {
  if (mode === 'word_bank') {
    const inter = wordBankInteractionSchema.safeParse(rawInteraction)
    const spec = wordBankSpecSchema.safeParse(rawSpec)
    if (!inter.success || !spec.success) return false
    return spec.data.blanks.length === inter.data.blanksCount
  }

  if (mode === 'categorization') {
    const inter = categorizationInteractionSchema.safeParse(rawInteraction)
    const spec = categorizationSpecSchema.safeParse(rawSpec)
    if (!inter.success || !spec.success) return false
    if (!hasUniqueIds(inter.data.categories) || !hasUniqueIds(inter.data.items)) return false
    const catIds = new Set(inter.data.categories.map((c) => c.id))
    const itemIds = new Set(inter.data.items.map((it) => it.id))
    const keys = Object.keys(spec.data.mapping)
    if (keys.length !== itemIds.size) return false
    return keys.every((id) => itemIds.has(id) && catIds.has(spec.data.mapping[id] ?? ''))
  }

  if (mode === 'matching') {
    const inter = matchingInteractionSchema.safeParse(rawInteraction)
    const spec = matchingSpecSchema.safeParse(rawSpec)
    if (!inter.success || !spec.success) return false
    if (!hasUniqueIds(inter.data.left) || !hasUniqueIds(inter.data.right)) return false
    const leftIds = new Set(inter.data.left.map((l) => l.id))
    const rightIds = new Set(inter.data.right.map((r) => r.id))
    const keys = Object.keys(spec.data.pairs)
    if (keys.length !== leftIds.size) return false
    return keys.every((id) => leftIds.has(id) && rightIds.has(spec.data.pairs[id] ?? ''))
  }

  return false
}

export function buildWordBankAnswer(blanks: readonly string[]): string {
  return JSON.stringify({ blanks })
}

export function buildCategorizationAnswer(assignments: Record<string, string>): string {
  return JSON.stringify({ assignments })
}

export function buildMatchingAnswer(pairs: Record<string, string>): string {
  return JSON.stringify({ pairs })
}

const studentAnswerPayloadSchema = z.union([
  z.object({ blanks: z.array(z.string()) }),
  z.object({ assignments: z.record(z.string(), z.string()) }),
  z.object({ pairs: z.record(z.string(), z.string()) }),
])

export type StudentInteractiveAnswer = z.infer<typeof studentAnswerPayloadSchema>

export function parseStudentInteractiveAnswer(
  raw: string | null | undefined,
): StudentInteractiveAnswer | null {
  if (!raw || raw.trim().length === 0) return null
  try {
    const parsed = studentAnswerPayloadSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** تنسيق ملخص الإجابة الصحيحة للأنماط التفاعلية دون تسريبها قبل الإرسال. */
export function formatInteractiveModelSummary(
  interaction: PracticeInteractionData | null | undefined,
  spec: PracticeAnswerSpec | null | undefined,
): string[] {
  if (!interaction || !spec) return []

  if (interaction.mode === 'word_bank' && 'blanks' in spec) {
    return spec.blanks.map((word, index) => `الفراغ ${index + 1}: ${word}`)
  }

  if (interaction.mode === 'categorization' && 'mapping' in spec) {
    const catById = new Map(interaction.categories.map((c) => [c.id, c.label]))
    return interaction.items.map((item) => {
      const cat = catById.get(spec.mapping[item.id] ?? '') ?? '—'
      return `${item.text} ← ${cat}`
    })
  }

  if (interaction.mode === 'matching' && 'pairs' in spec) {
    const rightById = new Map(interaction.right.map((r) => [r.id, r.text]))
    return interaction.left.map((leftItem) => {
      const target = rightById.get(spec.pairs[leftItem.id] ?? '') ?? '—'
      return `${leftItem.text} ↔ ${target}`
    })
  }

  return []
}

/** التحقق من اكتمال إدخال المتعلّم لأي نمط تدريب قبل تفعيل زر الإرسال. */
export function canSubmitPracticeInput(
  practice: {
    readonly selectionMode: PracticeSelectionMode
    readonly interactionData: PracticeInteractionData | null
  } | null,
  input: { readonly answer: string; readonly selected: readonly string[] },
): boolean {
  if (!practice) return false
  const mode = practice.selectionMode
  if (mode === 'open' || mode === 'fill_blank') {
    return input.answer.trim().length > 0
  }
  if (mode === 'word_bank' || mode === 'categorization' || mode === 'matching') {
    const parsed = parseStudentInteractiveAnswer(input.answer)
    const inter = practice.interactionData
    if (!parsed || !inter || inter.mode !== mode) return false
    if (inter.mode === 'word_bank' && 'blanks' in parsed) {
      return (
        parsed.blanks.length === inter.blanksCount &&
        parsed.blanks.every((word) => word.trim().length > 0)
      )
    }
    if (inter.mode === 'categorization' && 'assignments' in parsed) {
      return inter.items.every((it) => {
        const chosen = parsed.assignments[it.id]
        return typeof chosen === 'string' && inter.categories.some((c) => c.id === chosen)
      })
    }
    if (inter.mode === 'matching' && 'pairs' in parsed) {
      return inter.left.every((l) => {
        const target = parsed.pairs[l.id]
        return typeof target === 'string' && inter.right.some((r) => r.id === target)
      })
    }
    return false
  }
  return input.selected.length > 0
}
