import {
  formatInteractiveModelSummary,
  type PracticeSelectionMode,
  parseAnswerSpec,
  parseInteractionData,
  SELECTION_MODE_LABELS,
} from '#/features/learning/logic/interactive-practice'
import { tableRowsToLines } from './cms'

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : []
}

const STATUS_AR: Record<string, string> = {
  draft: 'مسودة',
  published: 'منشور',
  archived: 'مؤرشف',
}

function pushLine(lines: string[], label: string, value: string) {
  if (value) lines.push(`${label}: ${value}`)
}

/**
 * Formats any CMS revision snapshot (simple or composite practice/exam/table)
 * into complete readable Arabic preview lines for the editorial history drawer.
 */
export function formatRevisionPreview(entityTable: string, rawSnapshot: unknown): string[] {
  const snapshot = asRecord(rawSnapshot)
  if (!snapshot) return []

  const lines: string[] = []
  const status = asString(snapshot.status)
  if (status) pushLine(lines, 'الحالة', STATUS_AR[status] ?? status)

  if (entityTable === 'practice_items') {
    const mode = asString(snapshot.selectionMode) || asString(snapshot.selection_mode)
    const modeLabel =
      (mode in SELECTION_MODE_LABELS
        ? SELECTION_MODE_LABELS[mode as PracticeSelectionMode]
        : null) ?? 'اختيار واحد'
    pushLine(lines, 'طريقة الإجابة', modeLabel)
    pushLine(lines, 'المصدر', asString(snapshot.source))
    pushLine(lines, 'السؤال', asString(snapshot.prompt))

    const choices = Array.isArray(snapshot.choices) ? snapshot.choices : []
    const correct = new Set(asStringArray(snapshot.correctChoiceIds))
    for (const rawChoice of choices) {
      const choice = asRecord(rawChoice)
      if (!choice) continue
      const id = asString(choice.id)
      const body = asString(choice.body)
      if (!body && !id) continue
      const mark = correct.has(id) ? ' [صحيح]' : ''
      lines.push(`• ${id ? `${id}: ` : ''}${body}${mark}`)
    }

    const interaction = parseInteractionData(snapshot.interactionData ?? snapshot.interaction_data)
    const answerSpec = parseAnswerSpec(snapshot.answerSpec ?? snapshot.answer_spec)
    for (const summaryLine of formatInteractiveModelSummary(interaction, answerSpec)) {
      lines.push(`• ${summaryLine}`)
    }

    const modelAnswer = asString(snapshot.modelAnswer) || asString(snapshot.model_answer)
    pushLine(lines, 'الإجابة النموذجية', modelAnswer)
    const criteria = asStringArray(snapshot.selfCheckCriteria)
    if (criteria.length) pushLine(lines, 'معايير التحقق', criteria.join(' · '))
    pushLine(lines, 'التفسير / التوجيه', asString(snapshot.explanation))
    return lines
  }

  if (entityTable === 'exam_questions') {
    const kind = asString(snapshot.kind)
    const year = typeof snapshot.year === 'number' ? String(snapshot.year) : ''
    const header = [kind, year, asString(snapshot.topic), asString(snapshot.source)]
      .filter(Boolean)
      .join(' · ')
    pushLine(lines, 'البيانات', header)
    pushLine(lines, 'السياق / النص', asString(snapshot.passage))
    pushLine(lines, 'التعليمة', asString(snapshot.prompt))
    pushLine(
      lines,
      'التلميح المنهجي',
      asString(snapshot.methodologyTip) || asString(snapshot.methodology_tip),
    )

    const subs = Array.isArray(snapshot.subQuestions) ? snapshot.subQuestions : []
    for (const [index, rawSub] of subs.entries()) {
      const sub = asRecord(rawSub)
      if (!sub) continue
      const label = asString(sub.label) || String(index + 1)
      const verb = asString(sub.commandVerb)
      pushLine(lines, `الفرعي ${label}${verb ? ` (${verb})` : ''}`, asString(sub.prompt))
      pushLine(lines, `نموذج ${label}`, asString(sub.modelAnswer))
      const criteria = asStringArray(sub.criteria)
      if (criteria.length) pushLine(lines, `معايير ${label}`, criteria.join(' · '))
    }
    return lines
  }

  if (entityTable === 'content_tables' || entityTable === 'distinction_tables') {
    pushLine(lines, 'العنوان', asString(snapshot.title))
    const headers = asStringArray(snapshot.header ?? snapshot.columns)
    if (headers.length) pushLine(lines, 'الأعمدة', headers.join(' | '))
    for (const rowLine of tableRowsToLines(snapshot.rows, headers.length)) {
      if (rowLine.trim()) lines.push(`• ${rowLine}`)
    }
    pushLine(lines, 'القاعدة الذهبية', asString(snapshot.golden_rule))
    return lines
  }

  if (entityTable === 'religious_texts') {
    pushLine(lines, 'النوع', asString(snapshot.kind))
    pushLine(lines, 'النص', asString(snapshot.body))
    const refParts = [
      asString(snapshot.surah),
      asString(snapshot.ayah),
      asString(snapshot.reference),
    ]
      .filter(Boolean)
      .join(' · ')
    pushLine(lines, 'المرجع', refParts)
    return lines
  }

  if (entityTable === 'mindmaps') {
    pushLine(lines, 'عنوان الخريطة', asString(snapshot.title))
    pushLine(lines, 'الجذر', asString(snapshot.root_title))
    pushLine(lines, 'النوع', asString(snapshot.map_type))
    return lines
  }

  pushLine(lines, 'العنوان', asString(snapshot.title))
  pushLine(lines, 'المقدمة', asString(snapshot.intro))
  pushLine(lines, 'النص', asString(snapshot.body))
  pushLine(lines, 'الوجه', asString(snapshot.front))
  pushLine(lines, 'الظهر', asString(snapshot.back))
  pushLine(lines, 'السياق', asString(snapshot.passage))
  pushLine(lines, 'السؤال', asString(snapshot.prompt))
  pushLine(lines, 'التفسير', asString(snapshot.explanation))
  pushLine(lines, 'الإجابة النموذجية', asString(snapshot.modelAnswer))
  return lines
}
