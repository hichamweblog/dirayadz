import type { CmsRow } from '#/features/admin/components/cms/form-state'
import { type CmsEntity, linesToStringMatrix, tableRowsToLines } from '#/features/admin/logic/cms'
import { modes } from '#/features/learning/logic/path'
import type {
  ContentTable,
  DistinctionTable,
  LessonBlock,
  LessonSection,
  ReligiousText,
} from '#/features/learning/server/lesson.fns'

export type WorkspaceTab = 'lesson' | 'review' | 'practice' | 'exam'

export const WORKSPACE_TABS = (Object.keys(modes) as WorkspaceTab[]).map((tab) => ({
  tab,
  label: modes[tab],
}))

/** تبويب إداري إضافي لا يوجد في مسار الطالب (الطبقة المرجعية). */
export type AdminWorkspaceTab = WorkspaceTab | 'reference'

export const ADMIN_WORKSPACE_TABS: { tab: AdminWorkspaceTab; label: string }[] = [
  ...WORKSPACE_TABS,
  { tab: 'reference', label: 'الطبقة المرجعية' },
]

export function entityToWorkspaceTab(entity: CmsEntity): WorkspaceTab {
  switch (entity) {
    case 'memorization':
    case 'flashcard':
    case 'mindmap':
      return 'review'
    case 'practice':
      return 'practice'
    case 'exam_question':
      return 'exam'
    default:
      return 'lesson'
  }
}

export const STATUS_LABELS: Record<string, string> = {
  published: 'منشور',
  in_review: 'قيد المراجعة',
  draft: 'مسودة',
  archived: 'مؤرشف',
}

export const STATUS_TONES: Record<string, 'success' | 'warning' | 'neutral'> = {
  published: 'success',
  draft: 'warning',
  archived: 'neutral',
}

export type BookSnippetKind =
  | 'heading'
  | 'subheading'
  | 'bullet'
  | 'subbullet'
  | 'understand'
  | 'warning'
  | 'benefit'
  | 'quran'
  | 'hadith'

const SNIPPET_TEMPLATES: Record<
  BookSnippetKind,
  { wrapStart: string; wrapEnd: string; fallback: string }
> = {
  heading: { wrapStart: 'أولاً: ', wrapEnd: '', fallback: 'أولاً: عنوان العنصر' },
  subheading: { wrapStart: '1. ', wrapEnd: '', fallback: '1. عنوان فرعي' },
  bullet: { wrapStart: '● ', wrapEnd: '', fallback: '● المفهوم: النص التوضيحي' },
  subbullet: { wrapStart: '▪ ', wrapEnd: '', fallback: '▪ تفصيل فرعي: الشرح' },
  understand: {
    wrapStart: 'كيف يفهمها الطالب؟ ',
    wrapEnd: '',
    fallback: 'كيف يفهمها الطالب؟ تقريب الفكرة بأسلوب مبسط.',
  },
  warning: {
    wrapStart: 'قاعدة ذهبية: ',
    wrapEnd: '',
    fallback: 'قاعدة ذهبية: نقطة حاسمة في الامتحان.',
  },
  benefit: { wrapStart: 'فائدة: ', wrapEnd: '', fallback: 'فائدة: إضافة علمية تثري الفهم.' },
  quran: { wrapStart: '﴿', wrapEnd: '﴾ [السورة: 0]', fallback: '﴿نص الآية القرآنية﴾ [السورة: 0]' },
  hadith: { wrapStart: '«', wrapEnd: '» [رواه البخاري]', fallback: '«نص الحديث الشريف» [المصدر]' },
}

export function applyBookSnippet(
  currentText: string,
  kind: BookSnippetKind,
  selectionStart: number,
  selectionEnd: number,
): { nextText: string; caretPos: number } {
  const start = Math.max(0, Math.min(selectionStart, currentText.length))
  const end = Math.max(start, Math.min(selectionEnd, currentText.length))
  const selected = currentText.slice(start, end)
  const spec = SNIPPET_TEMPLATES[kind]
  const lineBlock = kind !== 'quran' && kind !== 'hadith'
  const needsLeadingNewline = lineBlock && start > 0 && currentText[start - 1] !== '\n'
  const prefix = needsLeadingNewline ? '\n' : ''

  const insert = selected
    ? `${prefix}${spec.wrapStart}${selected}${spec.wrapEnd}`
    : `${prefix}${spec.fallback}`

  const nextText = `${currentText.slice(0, start)}${insert}${currentText.slice(end)}`
  return { nextText, caretPos: start + insert.length }
}

export function normalizeEditableGrid(
  rawColumns: string[],
  rawRows: string[],
): { columns: string[]; grid: string[][] } {
  const columns = rawColumns.length > 0 ? rawColumns : ['العمود 1', 'العمود 2']
  const parsed = linesToStringMatrix(rawRows)
  const colCount = Math.max(columns.length, ...parsed.map((r) => r.length), 1)
  const paddedCols = Array.from({ length: colCount }, (_, i) => columns[i] ?? `العمود ${i + 1}`)
  const grid =
    parsed.length > 0
      ? parsed.map((row) => Array.from({ length: colCount }, (_, i) => row[i] ?? ''))
      : [Array.from({ length: colCount }, () => '')]
  return { columns: paddedCols, grid }
}

export function gridToRowLines(grid: string[][]): string[] {
  return grid.map((row) =>
    row.map((cell) => cell.replaceAll(/\s*\|\s*/g, ' / ').trim()).join(' | '),
  )
}

export function sortCmsRows(rows: CmsRow[]): CmsRow[] {
  return [...rows].sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
}

export function toLessonSections(rows: CmsRow[]): LessonSection[] {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ''),
    intro: typeof row.intro === 'string' ? row.intro : null,
  }))
}

export function toLessonBlocks(rows: CmsRow[]): LessonBlock[] {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    sectionId: typeof row.section_id === 'string' ? row.section_id : null,
    kind: (typeof row.kind === 'string' ? row.kind : 'narrative') as LessonBlock['kind'],
    body: String(row.body ?? ''),
    emphasis: [],
  }))
}

export function toContentTables(rows: CmsRow[]): ContentTable[] {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    sectionId: typeof row.section_id === 'string' ? row.section_id : null,
    tableType: String(row.table_type ?? 'structured_content'),
    title: String(row.title ?? ''),
    header: Array.isArray(row.header) ? row.header.map(String) : [],
    rows: Array.isArray(row.rows)
      ? row.rows.map((r) => (Array.isArray(r) ? r.map(String) : []))
      : [],
    isComparison: Boolean(row.is_comparison_matrix),
  }))
}

export function toDistinctionTables(rows: CmsRow[]): DistinctionTable[] {
  return sortCmsRows(rows).map((row) => {
    const columns = Array.isArray(row.columns) ? row.columns.map(String) : []
    const matrix = linesToStringMatrix(tableRowsToLines(row.rows, columns.length))
    const mappedRows = matrix.map((cells) => {
      const record: Record<string, string> = {}
      cells.forEach((cell, idx) => {
        record[`col_${idx + 1}`] = cell
      })
      return record
    })
    return {
      id: String(row.id),
      sectionId: typeof row.section_id === 'string' ? row.section_id : null,
      title: String(row.title ?? ''),
      columns,
      rows: mappedRows,
      goldenRule: typeof row.golden_rule === 'string' ? row.golden_rule : null,
    }
  })
}

export function toReligiousTexts(rows: CmsRow[]): ReligiousText[] {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    kind: (typeof row.kind === 'string' ? row.kind : 'quran') as ReligiousText['kind'],
    body: String(row.body ?? ''),
    reference: typeof row.reference === 'string' ? row.reference : null,
    surah: typeof row.surah === 'string' ? row.surah : null,
    ayah: typeof row.ayah === 'string' ? row.ayah : null,
  }))
}

export function toEnrichmentItems(rows: CmsRow[]) {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
  }))
}

export function toMemorizationItems(rows: CmsRow[]) {
  return sortCmsRows(rows).map((row) => ({
    id: String(row.id),
    body: String(row.body ?? ''),
    emphasis: [],
  }))
}
