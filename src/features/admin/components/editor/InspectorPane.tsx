import { useState } from 'react'
import { Badge, Button, Field, inputClass } from '#/components/ui/primitives'
import type { useEditorDrafts } from '#/features/admin/hooks/use-editor-drafts'
import type {
  AuthoringElementInput,
  AuthoringRelationInput,
  ValidationIssue,
} from '#/features/admin/logic/authoring-validation'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  CONTENT_RELATION_TYPES,
  CONTENT_STATUS_LABELS,
  CONTENT_STATUSES,
  ORIGIN_SOURCE_LABELS,
  type OriginSource,
  PEDAGOGICAL_FOCUS_LABELS,
  PEDAGOGICAL_FOCUSES,
  RELATION_TYPE_LABELS,
} from '#/features/learning/logic/curriculum-model'

export function InspectorPane({
  element,
  nodes,
  relations,
  texts,
  drafts,
  issues,
  schemaExtended,
  busy,
  onSaveRelation,
  onDeleteRelation,
}: {
  element: AuthoringElementInput | null
  nodes: Array<{ id: string; title: string }>
  relations: AuthoringRelationInput[]
  texts: Array<{ id: string; body: string }>
  drafts: ReturnType<typeof useEditorDrafts>
  issues: ValidationIssue[]
  schemaExtended: boolean
  busy: boolean
  onSaveRelation: (
    entity: CmsEntity,
    id: string | null,
    values: Record<string, unknown>,
  ) => Promise<string | null>
  onDeleteRelation: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const [relTargetId, setRelTargetId] = useState('')
  const [relType, setRelType] = useState('infers_from')

  if (!element) {
    return (
      <aside className="rounded-card border-2 border-text bg-surface p-3 text-[15px] text-muted">
        حدّد عنصرًا من الشجرة لعرض خصائصه وروابطه ومصدره العلمي.
      </aside>
    )
  }

  const isNew = element.id === 'NEW-ELEMENT-DRAFT'
  const draftKey = `lesson_block:${isNew ? 'new' : element.id}`
  const isVirtual = element.id.endsWith('-CTX') || element.id.endsWith('-STARTER')
  const elementIssues = issues.filter((i) => i.entityId === element.id)
  const linkedRelations = relations.filter(
    (r) => r.sourceId === element.id || r.targetId === element.id,
  )

  const patch = (updates: Partial<AuthoringElementInput>) => {
    drafts.write(draftKey, { ...element, ...updates })
  }

  function toggleNode(nodeId: string) {
    if (!element) return
    const exists = element.nodeIds.includes(nodeId)
    patch({
      nodeIds: exists
        ? element.nodeIds.filter((id) => id !== nodeId)
        : [...element.nodeIds, nodeId],
    })
  }

  return (
    <aside
      aria-label="خصائص العنصر والعلاقات العلمية"
      className="flex min-w-0 flex-col gap-4 rounded-card border-2 border-text bg-surface p-3"
    >
      <h2 className="border-b-2 border-border-soft pb-2 text-[18px] font-extrabold text-primary">
        الخصائص والروابط العلمية
      </h2>

      {elementIssues.length > 0 ? (
        <div className="space-y-1.5 rounded-control border-2 border-danger bg-danger-soft p-2.5 text-[16px]">
          {elementIssues.map((iss) => (
            <p key={`${iss.code}:${iss.entityId}:${iss.messageAr}`} className="font-bold text-text">
              • {iss.messageAr}
            </p>
          ))}
        </div>
      ) : null}

      <fieldset disabled={busy || isVirtual} className="space-y-3">
        <Field label="الغرض المعرفي">
          <div className="flex flex-wrap gap-1.5">
            {PEDAGOGICAL_FOCUSES.map((focus) => (
              <button
                key={focus}
                type="button"
                aria-pressed={element.pedagogicalFocus === focus}
                onClick={() => patch({ pedagogicalFocus: focus })}
                className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold transition ${
                  element.pedagogicalFocus === focus
                    ? 'border-text bg-accent-yellow text-text'
                    : 'border-border bg-surface text-muted'
                }`}
              >
                {PEDAGOGICAL_FOCUS_LABELS[focus]}
              </button>
            ))}
          </div>
        </Field>

        <Field label="حالة النشر">
          <select
            className={inputClass}
            value={element.status}
            onChange={(e) => patch({ status: e.target.value })}
          >
            {CONTENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {CONTENT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </Field>

        <div className="space-y-1.5 rounded-control border-2 border-border-soft bg-surface-tint p-2.5 text-[15px]">
          <p className="font-bold text-text">المصدر والأمانة العلمية:</p>
          <Badge tone={element.originSource === 'ai_suggested' ? 'warning' : 'neutral'}>
            {ORIGIN_SOURCE_LABELS[(element.originSource as OriginSource) ?? 'json_sot']}
          </Badge>
          {element.originRef ? (
            <p className="text-[15px] text-muted">
              المرجع: <bdi dir="ltr">{element.originRef}</bdi>
            </p>
          ) : null}
        </div>

        <Field label={`العقد المعرفية المرتبطة (${element.nodeIds.length})`}>
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-control border-2 border-border-soft p-2">
            {nodes.map((node) => {
              const checked = element.nodeIds.includes(node.id)
              return (
                <label key={node.id} className="flex cursor-pointer items-center gap-2 text-[15px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleNode(node.id)}
                    className="h-4 w-4"
                  />
                  <span className="truncate">{node.title}</span>
                </label>
              )
            })}
          </div>
        </Field>
      </fieldset>

      {schemaExtended && !isNew && !isVirtual ? (
        <div className="space-y-2 border-t-2 border-border-soft pt-3">
          <p className="text-[15px] font-bold text-secondary">
            العلاقات الصريحة ({linkedRelations.length})
          </p>
          {linkedRelations.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded border border-border-soft bg-surface-soft/40 px-2 py-1.5 text-[15px]"
            >
              <span>
                {RELATION_TYPE_LABELS[r.relationType as keyof typeof RELATION_TYPE_LABELS] ??
                  r.relationType}{' '}
                → <bdi dir="ltr">{r.targetId}</bdi>
              </span>
              <button
                type="button"
                onClick={() => void onDeleteRelation('content_relation', r.id)}
                className="font-bold text-danger"
              >
                حذف
              </button>
            </div>
          ))}
          <div className="space-y-1.5">
            <select
              className={inputClass}
              value={relType}
              onChange={(e) => setRelType(e.target.value)}
            >
              {CONTENT_RELATION_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {RELATION_TYPE_LABELS[rt]}
                </option>
              ))}
            </select>
            <select
              className={inputClass}
              value={relTargetId}
              onChange={(e) => setRelTargetId(e.target.value)}
            >
              <option value="">اربط بنص شرعي...</option>
              {texts.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.body.slice(0, 50)}
                </option>
              ))}
            </select>
            <Button
              tone="ghost"
              disabled={busy || !relTargetId}
              onClick={() =>
                void onSaveRelation('content_relation', null, {
                  sourceType: 'lesson_block',
                  sourceId: element.id,
                  relationType: relType,
                  targetType: 'religious_text',
                  targetId: relTargetId,
                  note: null,
                  position: linkedRelations.length,
                }).then((id) => {
                  if (id) setRelTargetId('')
                })
              }
              className="w-full text-[15px]"
            >
              + توثيق العلاقة
            </Button>
          </div>
        </div>
      ) : null}
    </aside>
  )
}
