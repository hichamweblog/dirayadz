import { SELECTION_MODE_LABELS } from './interactive-practice'

export const modes = {
  lesson: 'افهم',
  review: 'احفظ',
  practice: 'تدرب',
  exam: 'أجب بمنهجية',
} as const
export type Mode = keyof typeof modes
export const formats = {
  ...SELECTION_MODE_LABELS,
  bac: 'منسوب إلى البكالوريا',
  extraction: 'تحليل السندات',
  suggested: 'سؤال مقترح / شبيه',
}
export const states = {
  new: 'لم تبدأ',
  partial: 'محاولة جزئية',
  attempted: 'تمت المحاولة',
  reviewed: 'كُشف النموذج',
  retry: 'للمراجعة',
  right: 'إجابة صحيحة',
  wrong: 'إجابة خاطئة',
}
export const origins = {
  document: 'مرجع وثائقي',
  adapted: 'نشاط مولّد من وثيقة',
  studio: 'نشاط تدريبي',
  unknown: 'الأصل غير موثّق',
}
export function origin(source?: string | null): keyof typeof origins {
  if (source === 'docx_generated' || source === 'curriculum_generated_interactive') return 'adapted'
  if (source === 'studio_quiz') return 'studio'
  return source && /^(docx_sec\d+$)|\.(pdf|docx)\b/i.test(source) ? 'document' : 'unknown'
}
export type Entry = {
  sectionIds: string[]
  unitId: string
  id: string
  tab: 'practice' | 'exam'
  format: keyof typeof formats
  year: number | null
  prompt: string
  state: keyof typeof states
  draft: boolean
  origin: keyof typeof origins
}

// Histories arrive newest first. A later retry supersedes an older result.
export function latestBy<T>(rows: T[], key: (row: T) => string) {
  const latest = new Map<string, T>()
  for (const row of rows) if (!latest.has(key(row))) latest.set(key(row), row)
  return latest
}
export function writtenState(
  ids: string[],
  latest: ReadonlyMap<string, { revealed: boolean; selfAssessment: string | null }>,
) {
  const found = ids.flatMap((id) => latest.get(id) ?? [])
  if (!found.length) return 'new'
  if (found.length < ids.length) return 'partial'
  if (found.some((a) => a.selfAssessment === 'needs_review' || a.selfAssessment === 'incomplete'))
    return 'retry'
  return found.every((a) => a.revealed) ? 'reviewed' : 'attempted'
}
export function nextStep(path: {
  resume: Mode | null
  due: number
  readingDone: boolean
  practiceLeft: number
  writingLeft: number
}): Mode {
  if (path.resume) return path.resume
  if (path.due) return 'review'
  if (!path.readingDone) return 'lesson'
  if (path.practiceLeft) return 'practice'
  return path.writingLeft ? 'exam' : 'review'
}
export function roundSummary(results: ReadonlyMap<string, boolean | null>) {
  const wrong: string[] = []
  let correct = 0,
    open = 0
  for (const [id, value] of results) {
    if (value === null) open++
    else if (value) correct++
    else wrong.push(id)
  }
  return { wrong, correct, open }
}
