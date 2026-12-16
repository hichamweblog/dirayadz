export type CmsEntity =
  | 'section'
  | 'lesson_stage'
  | 'lesson_block'
  | 'content_relation'
  | 'memorization'
  | 'flashcard'
  | 'practice'
  | 'exam_question'
  | 'religious_text'
  | 'content_table'
  | 'distinction_table'
  | 'rule'
  | 'benefit'
  | 'mindmap'

export const CMS_ENTITIES: readonly CmsEntity[] = [
  'section',
  'lesson_stage',
  'lesson_block',
  'content_relation',
  'memorization',
  'flashcard',
  'practice',
  'exam_question',
  'religious_text',
  'content_table',
  'distinction_table',
  'rule',
  'benefit',
  'mindmap',
] as const

export const CMS_ENTITY_LABELS: { entity: CmsEntity; label: string }[] = [
  { entity: 'section', label: 'المحاور' },
  { entity: 'lesson_stage', label: 'مراحل التعلم' },
  { entity: 'lesson_block', label: 'عناصر الدرس' },
  { entity: 'content_relation', label: 'الروابط العلمية' },
  { entity: 'memorization', label: 'الحفظ' },
  { entity: 'flashcard', label: 'البطاقات' },
  { entity: 'practice', label: 'التدريب' },
  { entity: 'exam_question', label: 'الامتحان' },
  { entity: 'religious_text', label: 'النصوص' },
  { entity: 'content_table', label: 'الجداول' },
  { entity: 'distinction_table', label: 'جداول التمييز' },
  { entity: 'rule', label: 'القواعد' },
  { entity: 'benefit', label: 'الفوائد' },
  { entity: 'mindmap', label: 'الخريطة الذهنية' },
]

export const CMS_TABLE_BY_ENTITY: Record<CmsEntity, string> = {
  section: 'unit_sections',
  lesson_stage: 'lesson_stages',
  lesson_block: 'lesson_blocks',
  content_relation: 'content_relations',
  memorization: 'memorization_summaries',
  flashcard: 'flashcards',
  practice: 'practice_items',
  exam_question: 'exam_questions',
  religious_text: 'religious_texts',
  content_table: 'content_tables',
  distinction_table: 'distinction_tables',
  rule: 'unit_rules',
  benefit: 'unit_benefits',
  mindmap: 'mindmap_nodes',
}

/**
 * Converts stored table rows into pipe-delimited editor lines.
 * Supports both `string[][]` (content_tables) and `Record<string, string>[]`
 * with `col_1`, `col_2`, ... keys (distinction_tables).
 */
export function tableRowsToLines(value: unknown, columnCount = 0): string[] {
  if (!Array.isArray(value)) return []
  return value.map((row) => {
    if (Array.isArray(row)) {
      return row.map((cell) => String(cell ?? '')).join(' | ')
    }
    if (row && typeof row === 'object') {
      const record = row as Record<string, unknown>
      const colKeys = Object.keys(record)
        .filter((key) => /^col_\d+$/.test(key))
        .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))

      if (colKeys.length > 0 || columnCount > 0) {
        const total = Math.max(columnCount, colKeys.length)
        return Array.from({ length: total }, (_, index) =>
          String(record[`col_${index + 1}`] ?? ''),
        ).join(' | ')
      }

      return Object.values(record)
        .map((cell) => String(cell ?? ''))
        .join(' | ')
    }
    return String(row ?? '')
  })
}

export function linesToStringMatrix(lines: string[]): string[][] {
  return lines
    .filter((line) => line.trim().length > 0)
    .map((line) => line.split('|').map((cell) => cell.trim()))
}

export function reportTabToCmsEntity(tab: string | null | undefined): CmsEntity {
  switch (tab) {
    case 'review':
      return 'flashcard'
    case 'practice':
      return 'practice'
    case 'exam':
      return 'exam_question'
    default:
      return 'lesson_block'
  }
}

export function pctRatio(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((part / total) * 1000) / 10
}
