import { useContext, useEffect, useRef, useState } from 'react'
import { Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { sortCmsRows } from '#/features/admin/logic/wysiwyg'
import { DraftContext, useEditorialForm } from '../../hooks/use-editor-drafts'
import { blank, type CmsRow, type FormState, fromRow, text } from './form-state'

function MindmapNodeInlineEditor({
  editingId,
  initialValues,
  nodes,
  busy,
  onSave,
  onDelete,
  onCancel,
}: {
  editingId: string | null
  initialValues: FormState
  nodes: CmsRow[]
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    'mindmap',
    editingId,
    initialValues,
    onCancel,
  )

  return (
    <div className="my-2 space-y-2 rounded-control border-2 border-text bg-surface p-3 shadow-hard-sm">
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
      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            حفظ الفرع
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId && onDelete ? (
          <Button size="sm" tone="danger" disabled={busy} onClick={() => void onDelete()}>
            حذف الفرع
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function ReviewMindmapEditor({
  unitTitle,
  mindmap,
  mindmapNodes,
  busy,
  focusNodeId,
  onSaveMeta,
  onSaveNode,
  onDeleteNode,
}: {
  unitTitle: string
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  busy: boolean
  focusNodeId: string | null
  onSaveMeta: (data: {
    title: string
    rootTitle: string
    mapType: string | null
  }) => Promise<boolean>
  onSaveNode: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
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
        busy={busy}
        onSave={async (values) => {
          const savedId = await onSaveNode('mindmap', id, values)
          if (savedId) {
            setEditingNodeId(null)
            setAddingParentId(undefined)
          }
        }}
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

  function renderBranch(node: CmsRow, depth: number) {
    const id = String(node.id)
    const children = childrenOf(id)
    const isEditing = editingNodeId === id
    const isAddingHere = addingParentId === id

    return (
      <li key={id} style={{ marginInlineStart: depth === 0 ? 0 : 14 }}>
        {isEditing ? (
          renderNodeForm(id)
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border-2 border-border bg-surface px-3 py-2">
            <span className="text-[17px] font-medium text-text">
              <span className="me-1.5 text-secondary">{children.length > 0 ? '+' : '•'}</span>
              {String(node.title ?? '')}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => startAddChild(id)}
                className="min-h-8 rounded-control border-2 border-border px-2 text-[13px] font-semibold text-secondary hover:bg-surface-soft"
              >
                + فرعي
              </button>
              <button
                type="button"
                onClick={() => startEditNode(node)}
                className="min-h-8 rounded-control border-2 border-border px-2 text-[13px] font-semibold text-primary hover:bg-surface-soft"
              >
                تعديل
              </button>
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

  return (
    <section className="space-y-3">
      <SectionTitle
        title={String(mindmap?.title ?? 'الخريطة الذهنية')}
        hint="عدّل فروع الخريطة أو أضف فروعاً جديدة مباشرة على الشجرة."
        action={
          <div className="flex gap-2">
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
    </section>
  )
}
