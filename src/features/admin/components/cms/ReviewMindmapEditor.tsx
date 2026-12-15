import { useEffect, useRef, useState } from 'react'
import { Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { sortCmsRows } from '#/features/admin/logic/wysiwyg'
import { blank, type CmsRow, type FormState, fromRow, text } from './form-state'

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
  const nodes = sortCmsRows(mindmapNodes)
  const roots = nodes.filter((node) => !node.parent_id)
  const childrenOf = (id: string) => nodes.filter((node) => String(node.parent_id ?? '') === id)

  const [editingMeta, setEditingMeta] = useState(false)
  const [metaTitle, setMetaTitle] = useState(String(mindmap?.title ?? `خريطة ${unitTitle}`))
  const [metaRoot, setMetaRoot] = useState(String(mindmap?.root_title ?? unitTitle))

  const [editingNodeId, setEditingNodeId] = useState<string | null>(focusNodeId)
  const [addingParentId, setAddingParentId] = useState<string | null | undefined>(undefined)
  const [nodeValues, setNodeValues] = useState<FormState>(() => {
    const found = focusNodeId ? nodes.find((n) => String(n.id) === focusNodeId) : null
    return found ? fromRow('mindmap', found, [], undefined, [], []) : blank('mindmap', null, 0)
  })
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
      setNodeValues(fromRow('mindmap', found, [], undefined, [], []))
    }
  }, [focusNodeId, nodes])

  function startEditNode(node: CmsRow) {
    setAddingParentId(undefined)
    setEditingNodeId(String(node.id))
    setNodeValues(fromRow('mindmap', node, [], undefined, [], []))
  }

  function startAddChild(parentId: string | null) {
    setEditingNodeId(null)
    setAddingParentId(parentId)
    setNodeValues({ parentId, title: '', position: nodes.length })
  }

  async function submitNode(id: string | null) {
    const savedId = await onSaveNode('mindmap', id, nodeValues)
    if (savedId) {
      setEditingNodeId(null)
      setAddingParentId(undefined)
    }
  }

  async function submitMeta() {
    const ok = await onSaveMeta({
      title: metaTitle.trim() || `خريطة ${unitTitle}`,
      rootTitle: metaRoot.trim() || unitTitle,
      mapType: typeof mindmap?.map_type === 'string' ? mindmap.map_type : null,
    })
    if (ok) setEditingMeta(false)
  }

  function renderNodeForm(id: string | null) {
    return (
      <div className="my-2 space-y-2 rounded-control border-2 border-text bg-surface p-3 shadow-hard-sm">
        <div className="grid gap-2 md:grid-cols-[1fr_220px_90px]">
          <Field label="عنوان الفرع">
            <input
              className={inputClass}
              value={text(nodeValues, 'title')}
              onChange={(event) => setNodeValues({ ...nodeValues, title: event.target.value })}
            />
          </Field>
          <Field label="يتبع الفرع">
            <select
              className={inputClass}
              value={text(nodeValues, 'parentId')}
              onChange={(event) =>
                setNodeValues({ ...nodeValues, parentId: event.target.value || null })
              }
            >
              <option value="">فرع رئيسي (تحت الجذر)</option>
              {nodes
                .filter((n) => String(n.id) !== id)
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
              value={Number(nodeValues.position ?? 0)}
              onChange={(event) =>
                setNodeValues({ ...nodeValues, position: Number(event.target.value) })
              }
            />
          </Field>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void submitNode(id)}>
              حفظ الفرع
            </Button>
            <Button
              size="sm"
              tone="ghost"
              disabled={busy}
              onClick={() => {
                setEditingNodeId(null)
                setAddingParentId(undefined)
              }}
            >
              إلغاء
            </Button>
          </div>
          {id ? (
            <Button
              size="sm"
              tone="danger"
              disabled={busy}
              onClick={async () => {
                if (await onDeleteNode('mindmap', id)) setEditingNodeId(null)
              }}
            >
              حذف الفرع
            </Button>
          ) : null}
        </div>
      </div>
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
        {isAddingHere ? renderNodeForm(null) : null}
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
                value={metaTitle}
                onChange={(event) => setMetaTitle(event.target.value)}
              />
            </Field>
            <Field label="العقدة الجذرية">
              <input
                className={inputClass}
                value={metaRoot}
                onChange={(event) => setMetaRoot(event.target.value)}
              />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void submitMeta()}>
              حفظ بيانات الخريطة
            </Button>
            <Button size="sm" tone="ghost" onClick={() => setEditingMeta(false)}>
              إلغاء
            </Button>
          </div>
        </Card>
      ) : null}

      <Card className="bg-surface-soft">
        <p className="text-center font-heading text-[20px] font-extrabold text-primary">
          {String(mindmap?.root_title ?? unitTitle)}
        </p>
        {addingParentId === null ? renderNodeForm(null) : null}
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
