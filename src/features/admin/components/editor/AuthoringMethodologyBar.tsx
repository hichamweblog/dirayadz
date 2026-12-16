import { Badge } from '#/components/ui/primitives'
import type { StudioMode, StudioPayload, StudioUnitHeader } from '../../hooks/useAuthoringStudio'
import { QualityPanel } from '../cms/QualityPanel'

/**
 * شريط فحص التطابق المنهجي للوحدة عبر الأركان الأربعة مع لوحة الجودة.
 */
export function AuthoringMethodologyBar({
  unit,
  payload,
  onNavigatePillar,
}: {
  unit: StudioUnitHeader
  payload: StudioPayload
  onNavigatePillar: (next: StudioMode) => void
}) {
  const activeMem = payload.memorization.filter((m) => m.is_official_conceptual !== false)
  const missingClozeCount = activeMem.filter(
    (m) => !Array.isArray(m.hidden_phrases) || m.hidden_phrases.length === 0,
  ).length

  const keyByPracticeId = new Map(payload.answerKeys.map((k) => [String(k.practice_id), k]))
  const missingPracticeExpl = payload.practice.filter((p) => {
    const k = keyByPracticeId.get(String(p.id))
    return typeof k?.explanation !== 'string' || !k.explanation.trim()
  }).length

  const interactiveModesSet = new Set(
    payload.practice.map((p) => String(p.selection_mode ?? 'single')),
  )
  const missingInteractiveCount = (
    ['true_false', 'word_bank', 'categorization', 'matching'] as const
  ).filter((m) => !interactiveModesSet.has(m)).length

  const missingExamTips = payload.examQuestions.filter(
    (q) => typeof q.methodology_tip !== 'string' || !q.methodology_tip.trim(),
  ).length
  const missingSubVerbs = payload.examSubQuestions.filter(
    (s) => typeof s.command_verb !== 'string' || !s.command_verb.trim(),
  ).length

  const parentIds = new Set(
    payload.mindmapNodes
      .map((n) => (typeof n.parent_id === 'string' ? n.parent_id : ''))
      .filter(Boolean),
  )
  const memNodeIds = new Set<string>()
  for (const m of payload.memorization) {
    if (Array.isArray(m.node_ids)) {
      for (const nid of m.node_ids) memNodeIds.add(String(nid))
    }
  }
  const emptyMindmapLeaves = payload.mindmapNodes.filter((n) => {
    if (parentIds.has(String(n.id))) return false
    const hasDirect =
      (typeof n.summary_content === 'string' && n.summary_content.trim().length > 0) ||
      (typeof n.memorization_id === 'string' && n.memorization_id.trim().length > 0)
    const refs = Array.isArray(n.node_ids) ? n.node_ids.map((x) => String(x)) : []
    return !hasDirect && !refs.some((id) => memNodeIds.has(id))
  }).length

  return (
    <div className="space-y-3">
      <div className="grid gap-2 rounded-card border-2 border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigatePillar('understand')}
          className="flex min-h-14 flex-col items-start justify-center gap-1 rounded-control border-2 border-border bg-surface-soft/50 px-3 py-2 text-start transition hover:border-text hover:bg-surface-soft"
        >
          <span className="text-[14px] font-extrabold text-primary">1. افهم — البناء والشرح</span>
          <span className="text-[13px] text-muted">
            فيديو: {unit.video_url ? 'متوفر' : 'غير مضاف'} · فروق:{' '}
            {payload.distinctionTables.length} · فوائد: {payload.benefits.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePillar('memorize')}
          className="flex min-h-14 flex-col items-start justify-center gap-1 rounded-control border-2 border-border bg-surface-soft/50 px-3 py-2 text-start transition hover:border-text hover:bg-surface-soft"
        >
          <span className="text-[14px] font-extrabold text-primary">2. احفظ — الملخص والخريطة</span>
          <span className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
            <span>ملخص: {activeMem.length}</span>
            {missingClozeCount > 0 ? (
              <Badge tone="warning">{missingClozeCount} بلا عبارات تسميع</Badge>
            ) : null}
            {emptyMindmapLeaves > 0 ? (
              <Badge tone="warning">{emptyMindmapLeaves} عقدة فارغة</Badge>
            ) : null}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePillar('practice')}
          className="flex min-h-14 flex-col items-start justify-center gap-1 rounded-control border-2 border-border bg-surface-soft/50 px-3 py-2 text-start transition hover:border-text hover:bg-surface-soft"
        >
          <span className="text-[14px] font-extrabold text-primary">3. تدرب — التفاعلي</span>
          <span className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
            <span>{payload.practice.length} سؤال</span>
            {missingInteractiveCount > 0 ? (
              <Badge tone="warning">ينقص {missingInteractiveCount} نمط تفاعلي</Badge>
            ) : (
              <Badge tone="success">كل الأنماط التفاعلية</Badge>
            )}
            {missingPracticeExpl > 0 ? (
              <Badge tone="warning">{missingPracticeExpl} بدون تعليل</Badge>
            ) : null}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePillar('exam')}
          className="flex min-h-14 flex-col items-start justify-center gap-1 rounded-control border-2 border-border bg-surface-soft/50 px-3 py-2 text-start transition hover:border-text hover:bg-surface-soft"
        >
          <span className="text-[14px] font-extrabold text-primary">
            4. أجب بمنهجية — البكالوريا
          </span>
          <span className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
            <span>{payload.examQuestions.length} موضوع</span>
            {missingExamTips > 0 ? (
              <Badge tone="warning">{missingExamTips} بلا تنبيه منهجي</Badge>
            ) : null}
            {missingSubVerbs > 0 ? (
              <Badge tone="warning">{missingSubVerbs} فرع بلا فعل أمر</Badge>
            ) : null}
          </span>
        </button>
      </div>

      <QualityPanel
        unitId={unit.id}
        data={{
          nodes: payload.nodes,
          practice: payload.practice,
          answerKeys: payload.answerKeys,
          texts: payload.texts,
          examQuestions: payload.examQuestions,
          examSubQuestions: payload.examSubQuestions,
          modelAnswers: payload.modelAnswers,
          memorization: payload.memorization,
          mindmapNodes: payload.mindmapNodes,
        }}
      />
    </div>
  )
}
