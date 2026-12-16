import {
  isInteractiveMode,
  isValidInteractivePair,
} from '#/features/learning/logic/interactive-practice'
import type { CmsEntity } from './cms'

type Row = Record<string, unknown>
export type QualityInput = Record<
  | 'nodes'
  | 'practice'
  | 'answerKeys'
  | 'texts'
  | 'examQuestions'
  | 'examSubQuestions'
  | 'modelAnswers',
  Row[]
>
export const reasons = {
  key: 'مفتاح إجابة ناقص',
  model: 'جزء أو إجابة نموذجية ناقصة',
  reference: 'نص شرعي بلا مرجع',
  verify: 'مطابقة السؤال مع أصل البكالوريا',
  source: 'مرجع السؤال مفقود',
  explanation: 'التعليل غير مرفق',
  link: 'الربط بالمفاهيم غير مكتمل',
  criteria: 'معايير التحقق غير مكتملة',
}
type Issue = { entity: CmsEntity; id: string; reason: keyof typeof reasons }
const missing = (value: unknown): boolean =>
  Array.isArray(value) ? !value.length || value.some(missing) : !String(value ?? '').trim()
export function qualityIssues(data: QualityInput) {
  const issues: Issue[] = []
  const nodes = new Set(data.nodes.map((n) => n.id))
  function flag(row: Row, entity: CmsEntity, reason: Issue['reason']) {
    issues.push({ entity, id: String(row.id), reason })
  }
  const keys = new Map(data.answerKeys.map((k) => [k.practice_id, k]))
  const models = new Map(data.modelAnswers.map((a) => [a.sub_question_id, a]))
  for (const row of data.texts)
    if (missing(row.reference) && !(row.surah && row.ayah)) flag(row, 'religious_text', 'reference')
  for (const p of data.practice) {
    if (p.status === 'archived') continue
    const key = keys.get(p.id)
    const mode = String(p.selection_mode ?? 'single')
    const missingKey =
      !key ||
      (isInteractiveMode(mode)
        ? !isValidInteractivePair(mode, p.interaction_data, key.answer_spec)
        : missing(
            mode === 'open' || mode === 'fill_blank' ? key.model_answer : key.correct_choice_ids,
          ))
    if (missingKey) flag(p, 'practice', 'key')
    if (missing(key?.explanation)) flag(p, 'practice', 'explanation')
    if (!nodes.has(p.primary_node_id)) flag(p, 'practice', 'link')
    if (missing(p.source)) flag(p, 'practice', 'source')
  }
  for (const q of data.examQuestions) {
    if (q.status === 'archived') continue
    const parts = data.examSubQuestions.filter((s) => s.question_id === q.id)
    if (!parts.length || parts.some((s) => missing(models.get(s.id)?.model_answer)))
      flag(q, 'exam_question', 'model')
    if (parts.some((s) => missing(models.get(s.id)?.self_check_criteria)))
      flag(q, 'exam_question', 'criteria')
    if (
      parts.some(
        (s) =>
          !Array.isArray(s.node_ids) ||
          !s.node_ids.length ||
          s.node_ids.some((id) => !nodes.has(id)),
      )
    )
      flag(q, 'exam_question', 'link')
    if (missing(q.source)) flag(q, 'exam_question', 'source')
    if (q.kind === 'bac') flag(q, 'exam_question', 'verify')
  }
  return issues
}
