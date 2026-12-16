import { useContext, useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { sortCmsRows } from '#/features/admin/logic/wysiwyg'
import { InteractiveMindmap } from '#/features/learning/components/InteractiveMindmap'
import { resolveMindmapNodeSummary } from '#/features/learning/logic/mindmap'
import type { MindmapNodeView } from '#/features/learning/server/review.fns'
import { DraftContext, useEditorialForm } from '../../hooks/use-editor-drafts'
import { blank, type CmsRow, type FormState, fromRow, text } from './form-state'
import { ItemVisibilityActions, type VisibilityToggleFn } from './ItemVisibilityActions'

function MindmapNodeInlineEditor({
  editingId,
  initialValues,
  nodes,
  memorization,
  busy,
  onSave,
  onToggleVisibility,
  onDelete,
  onCancel,
}: {
  editingId: string | null
  initialValues: FormState
  nodes: CmsRow[]
  memorization: CmsRow[]
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onToggleVisibility?: () => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    'mindmap',
    editingId,
    initialValues,
    onCancel,
  )
  const isHidden = text(values, 'status') === 'archived'

  return (
    <div className="my-2 space-y-3 rounded-control border-2 border-text bg-surface p-3.5 shadow-hard-sm">
      <div className="grid gap-2 md:grid-cols-[1fr_220px_90px]">
        <Field label="عنوان الفرع">
          <input
            className={inputClass}
            value={text(values, 'title')}
            onChange={(event) => setValues({ ...values, title: event.target.value })}
          />
        </Field>
        <Field label="يتبع الفرع">
          <select
            className={inputClass}
            value={text(values, 'parentId')}
            onChange={(event) => setValues({ ...values, parentId: event.target.value || null })}
          >
            <option value="">فرع رئيسي (تحت الجذر)</option>
            {nodes
              .filter((n) => String(n.id) !== editingId)
              .map((n) => (
                <option key={String(n.id)} value={String(n.id)}>
                  {String(n.title ?? n.id)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="الترتيب">
          <input
            type="number"
            className={inputClass}
            value={Number(values.position ?? 0)}
            onChange={(event) => setValues({ ...values, position: Number(event.target.value) })}
          />
        </Field>
      </div>

      <Field label="ربط بعنصر من ملخص الحفظ (يُعرض عند عدم كتابة ملخص خاص للفرع)">
        <select
          className={inputClass}
          value={text(values, 'memorizationId')}
          onChange={(event) => setValues({ ...values, memorizationId: event.target.value || null })}
        >
          <option value="">بدون ربط مباشر ببطاقة ملخص</option>
          {memorization.map((item) => {
            const label =
              typeof item.title === 'string' && item.title.trim()
                ? item.title.trim()
                : String(item.body ?? '').slice(0, 70)
            return (
              <option key={String(item.id)} value={String(item.id)}>
                {label}
              </option>
            )
          })}
        </select>
      </Field>

      <Field label="المحتوى التفاعلي للفرع (يظهر للطالب فور الضغط عليه في الخريطة)">
        <textarea
          rows={4}
          className={`${inputClass} min-h-24 leading-7`}
          value={text(values, 'summaryContent')}
          onChange={(event) => setValues({ ...values, summaryContent: event.target.value || null })}
          placeholder="اكتب هنا خلاصة هذا العنصر كما ستظهر للطالب عند النقر عليه..."
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            حفظ الفرع
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId ? (
          <ItemVisibilityActions
            hidden={isHidden}
            busy={busy}
            hideLabel="إخفاء الفرع"
            showLabel="إظهار الفرع"
            deleteLabel="حذف الفرع"
            onToggleVisibility={onToggleVisibility ? () => void onToggleVisibility() : undefined}
            onDelete={onDelete ? () => void onDelete() : undefined}
          />
        ) : null}
      </div>
    </div>
  )
}

export function ReviewMindmapEditor({
  unitTitle,
  mindmap,
  mindmapNodes,
  memorization = [],
  busy,
  focusNodeId,
  onSaveMeta,
  onSaveNode,
  onToggleVisibilityNode,
  onDeleteNode,
}: {
  unitTitle: string
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  memorization?: CmsRow[]
  busy: boolean
  focusNodeId: string | null
  onSaveMeta: (data: {
    title: string
    rootTitle: string
    mapType: string | null
  }) => Promise<boolean>
  onSaveNode: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
  onToggleVisibilityNode?: VisibilityToggleFn
  onDeleteNode: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const store = useContext(DraftContext)
  const nodes = sortCmsRows(mindmapNodes)
  const roots = nodes.filter((node) => !node.parent_id)
  const childrenOf = (id: string) => nodes.filter((node) => String(node.parent_id ?? '') === id)

  const originalMeta = {
    title: String(mindmap?.title ?? `خريطة ${unitTitle}`),
    rootTitle: String(mindmap?.root_title ?? unitTitle),
  }
  const metaDraft = store?.drafts.get('mindmap_meta')
  const meta = {
    title: typeof metaDraft?.title === 'string' ? metaDraft.title : originalMeta.title,
    rootTitle:
      typeof metaDraft?.rootTitle === 'string' ? metaDraft.rootTitle : originalMeta.rootTitle,
  }
  const setMeta = (next: { title: string; rootTitle: string }) => store?.write('mindmap_meta', next)

  const [editingMeta, setEditingMeta] = useState(false)
  const [previewStudentMap, setPreviewStudentMap] = useState(false)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(focusNodeId)
  const [addingParentId, setAddingParentId] = useState<string | null | undefined>(undefined)
  const appliedFocusRef = useRef<string | null>(focusNodeId)

  useEffect(() => {
    if (!focusNodeId) {
      appliedFocusRef.current = null
      return
    }
    if (appliedFocusRef.current === focusNodeId) return
    const found = nodes.find((n) => String(n.id) === focusNodeId)
    if (found) {
      appliedFocusRef.current = focusNodeId
      setAddingParentId(undefined)
      setEditingNodeId(String(found.id))
    }
  }, [focusNodeId, nodes])

  function startEditNode(node: CmsRow) {
    setAddingParentId(undefined)
    setEditingNodeId(String(node.id))
  }

  function startAddChild(parentId: string | null) {
    setEditingNodeId(null)
    setAddingParentId(parentId)
  }

  async function submitMeta() {
    const ok = await onSaveMeta({
      title: meta.title.trim() || `خريطة ${unitTitle}`,
      rootTitle: meta.rootTitle.trim() || unitTitle,
      mapType: typeof mindmap?.map_type === 'string' ? mindmap.map_type : null,
    })
    if (ok) {
      store?.write('mindmap_meta')
      setEditingMeta(false)
    }
  }

  function cancelMeta() {
    if (metaDraft && !window.confirm('تجاهل تعديلات بيانات الخريطة؟')) return
    store?.write('mindmap_meta')
    setEditingMeta(false)
  }

  function renderNodeForm(id: string | null, parentId: string | null = null) {
    const existing = id ? nodes.find((n) => String(n.id) === id) : undefined
    const initialValues = existing
      ? fromRow('mindmap', existing, [], undefined, [], [])
      : { ...blank('mindmap', null, nodes.length), parentId }
    return (
      <MindmapNodeInlineEditor
        key={id ?? `new:${parentId ?? 'root'}`}
        editingId={id}
        initialValues={initialValues}
        nodes={nodes}
        memorization={memorization}
        busy={busy}
        onSave={async (values) => {
          const savedId = await onSaveNode('mindmap', id, values)
          if (savedId) {
            setEditingNodeId(null)
            setAddingParentId(undefined)
          }
        }}
        onToggleVisibility={
          id && onToggleVisibilityNode
            ? async () => {
                const rawNode = nodes.find((item) => String(item.id) === id)
                await onToggleVisibilityNode('mindmap', id, rawNode?.status === 'archived')
              }
            : undefined
        }
        onDelete={
          id
            ? async () => {
                if (await onDeleteNode('mindmap', id)) setEditingNodeId(null)
              }
            : undefined
        }
        onCancel={() => {
          setEditingNodeId(null)
          setAddingParentId(undefined)
        }}
      />
    )
  }

  const memNodeIdsSet = new Set<string>()
  for (const m of memorization) {
    if (Array.isArray(m.node_ids)) {
      for (const nid of m.node_ids) memNodeIdsSet.add(String(nid))
    }
  }

  function renderBranch(node: CmsRow, depth: number) {
    const id = String(node.id)
    const children = childrenOf(id)
    const isEditing = editingNodeId === id
    const isAddingHere = addingParentId === id
    const isHidden = node.status === 'archived'
    const nodeRefs = Array.isArray(node.node_ids) ? node.node_ids.map((x) => String(x)) : []
    const hasLinkedSummary = Boolean(
      (typeof node.summary_content === 'string' && node.summary_content.trim()) ||
        (typeof node.memorization_id === 'string' && node.memorization_id.trim()) ||
        nodeRefs.some((refId) => memNodeIdsSet.has(refId)),
    )
    const isMissingLeafContent = children.length === 0 && !hasLinkedSummary

    return (
      <li key={id} style={{ marginInlineStart: depth === 0 ? 0 : 14 }}>
        {isEditing ? (
          renderNodeForm(id)
        ) : (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-control border-2 px-3 py-2 ${
              isHidden
                ? 'border-dashed border-muted bg-surface-tint/70 opacity-85'
                : 'border-border bg-surface'
            }`}
          >
            <span className="flex flex-wrap items-center gap-2 text-[17px] font-medium text-text">
              <span className="text-secondary">{children.length > 0 ? '+' : '•'}</span>
              <span>{String(node.title ?? '')}</span>
              {isHidden ? <Badge tone="neutral">فرع مخفي عن الطالب</Badge> : null}
              {hasLinkedSummary ? (
                <Badge tone="success">محتوى تفاعلي جاهز</Badge>
              ) : isMissingLeafContent ? (
                <Badge tone="warning">فرع نهائي بلا ملخص</Badge>
              ) : null}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => startAddChild(id)}
                className="min-h-12 rounded-control border-2 border-border px-3 text-[14px] font-semibold text-secondary hover:bg-surface-soft"
              >
                + فرعي
              </button>
              <ItemVisibilityActions
                hidden={isHidden}
                busy={busy}
                hideLabel="إخفاء"
                showLabel="إظهار"
                editLabel="تعديل"
                deleteLabel="حذف"
                onToggleVisibility={
                  onToggleVisibilityNode
                    ? () => void onToggleVisibilityNode('mindmap', id, isHidden)
                    : undefined
                }
                onEdit={() => startEditNode(node)}
                onDelete={() => void onDeleteNode('mindmap', id)}
              />
            </div>
          </div>
        )}
        {isAddingHere ? renderNodeForm(null, id) : null}
        {children.length > 0 ? (
          <ul className="mt-2 space-y-2 border-s-2 border-border ps-2">
            {children.map((child) => renderBranch(child, depth + 1))}
          </ul>
        ) : null}
      </li>
    )
  }

  const memorizationById = new Map(
    memorization
      .filter((m) => m.status !== 'archived' && m.show_in_memorize !== false)
      .map((m) => [
        String(m.id),
        {
          title: typeof m.title === 'string' ? m.title : null,
          body: String(m.body ?? ''),
        },
      ]),
  )
  const memorizationByNodeId = new Map<string, string[]>()
  for (const m of memorization) {
    if (m.status === 'archived' || m.show_in_memorize === false) continue
    const nIds = Array.isArray(m.node_ids) ? m.node_ids.map((x) => String(x)) : []
    const textBody =
      typeof m.title === 'string' && m.title.trim() ? `${m.title}\n${m.body}` : String(m.body ?? '')
    for (const nId of nIds) {
      const list = memorizationByNodeId.get(nId)
      if (list) list.push(textBody)
      else memorizationByNodeId.set(nId, [textBody])
    }
  }

  const previewNodes: MindmapNodeView[] = nodes
    .filter((n) => n.status !== 'archived')
    .map((n) => {
      const rawSummary = typeof n.summary_content === 'string' ? n.summary_content : null
      const memId = typeof n.memorization_id === 'string' ? n.memorization_id : null
      const nodeIds = Array.isArray(n.node_ids) ? n.node_ids.map((x) => String(x)) : []
      return {
        id: String(n.id),
        parentId: typeof n.parent_id === 'string' ? n.parent_id : null,
        title: String(n.title ?? ''),
        memorizationId: memId,
        nodeIds,
        summaryContent: resolveMindmapNodeSummary(
          { summaryContent: rawSummary, memorizationId: memId, nodeIds },
          { memorizationById, memorizationByNodeId },
        ),
      }
    })

  return (
    <section className="space-y-3">
      <SectionTitle
        title={String(mindmap?.title ?? 'الخريطة الذهنية')}
        hint="عدّل فروع الخريطة واربط كل فرع بملخصه ليظهر للطالب عند الضغط عليه."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              tone={previewStudentMap ? 'primary' : 'ghost'}
              onClick={() => setPreviewStudentMap((v) => !v)}
            >
              {previewStudentMap ? 'العودة لتحرير الفروع' : 'معاينة تجربة الطالب للخريطة'}
            </Button>
            <Button size="sm" tone="ghost" onClick={() => setEditingMeta((v) => !v)}>
              تعديل الجذر والعنوان
            </Button>
            <Button size="sm" tone="secondary" onClick={() => startAddChild(null)}>
              + فرع رئيسي
            </Button>
          </div>
        }
      />

      {editingMeta ? (
        <Card className="space-y-3 border-2 border-primary bg-surface">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="عنوان الخريطة">
              <input
                className={inputClass}
                value={meta.title}
                onChange={(event) => setMeta({ ...meta, title: event.target.value })}
              />
            </Field>
            <Field label="العقدة الجذرية">
              <input
                className={inputClass}
                value={meta.rootTitle}
                onChange={(event) => setMeta({ ...meta, rootTitle: event.target.value })}
              />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void submitMeta()}>
              حفظ بيانات الخريطة
            </Button>
            <Button size="sm" tone="ghost" onClick={cancelMeta}>
              إلغاء
            </Button>
          </div>
        </Card>
      ) : null}

      {previewStudentMap ? (
        <InteractiveMindmap title={meta.title} rootTitle={meta.rootTitle} nodes={previewNodes} />
      ) : (
        <Card className="bg-surface-soft">
          <p className="text-center font-heading text-[20px] font-extrabold text-primary">
            {String(mindmap?.root_title ?? unitTitle)}
          </p>
          {addingParentId === null ? renderNodeForm(null, null) : null}
          <ul className="mt-4 space-y-2">{roots.map((node) => renderBranch(node, 0))}</ul>
          {roots.length === 0 && addingParentId !== null ? (
            <p className="mt-3 text-center text-[16px] text-muted">
              لم تُضف فروع لهذه الخريطة بعد. اضغط «+ فرع رئيسي» لإضافة أول فرع.
            </p>
          ) : null}
        </Card>
      )}
    </section>
  )
}
