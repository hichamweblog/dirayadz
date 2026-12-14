import { useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card } from '#/components/ui/primitives'
import { CMS_ENTITY_LABELS, CMS_TABLE_BY_ENTITY, type CmsEntity } from '#/features/admin/logic/cms'
import {
  deleteContentFn,
  restoreRevisionFn,
  saveContentFn,
} from '#/features/admin/server/content.fns'
import { EntityForm } from './cms/EntityForm'
import { blank, type CmsRow, type FormState, fromRow, listFor, tableValues } from './cms/form-state'
import { ItemPreview } from './cms/ItemPreview'
import { ItemsSidebar } from './cms/ItemsSidebar'
import { UnitMetaCard } from './cms/UnitMetaCard'

export function UnitContentEditor({
  unit,
  sections,
  payload,
  initialEntity = 'lesson_block',
  initialItemId = null,
}: {
  unit: {
    id: string
    title_ar: string
    subtitle_ar: string | null
    learning_objective?: string | null
    official_unit_numbers?: number[] | null
    is_free: boolean
    status: string
    position: number
  }
  sections: unknown[]
  payload: Record<string, unknown>
  initialEntity?: CmsEntity
  initialItemId?: string | null
}) {
  const sectionRows = sections as CmsRow[]
  const router = useRouter()
  const [entity, setEntity] = useState<CmsEntity>(initialEntity)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [values, setValues] = useState<FormState>(() =>
    blank(initialEntity, sectionRows[0]?.id ? String(sectionRows[0].id) : null, 0),
  )
  const [showPreview, setShowPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const openRow = useCallback(
    (targetEntity: CmsEntity, row: CmsRow) => {
      setEditingId(String(row.id))
      const choiceRows = (payload.choices ?? []) as CmsRow[]
      const keyRows = (payload.answerKeys ?? []) as CmsRow[]
      const subRows = (payload.examSubQuestions ?? []) as CmsRow[]
      const answerRows = (payload.modelAnswers ?? []) as CmsRow[]
      const practiceChoices = choiceRows.filter((choice) => choice.practice_id === row.id)
      const key = keyRows.find((item) => item.practice_id === row.id)
      const subs = subRows.filter((sub) => sub.question_id === row.id)
      setValues(fromRow(targetEntity, row, practiceChoices, key, subs, answerRows))
      setError(null)
      setNotice(null)
    },
    [payload],
  )

  useEffect(() => {
    if (!initialItemId) return
    const targetRow = listFor(payload, initialEntity).find(
      (item) => String(item.id) === initialItemId,
    )
    if (targetRow) {
      setEntity(initialEntity)
      openRow(initialEntity, targetRow)
    }
  }, [initialEntity, initialItemId, payload, openRow])

  function startCreate() {
    setEditingId(null)
    setValues(
      blank(
        entity,
        sectionRows[0]?.id ? String(sectionRows[0].id) : null,
        listFor(payload, entity).length,
      ),
    )
    setError(null)
    setNotice(null)
  }

  async function handleActionResult(
    result: { ok: boolean; message?: string },
    successMessage?: string,
  ) {
    setBusy(false)
    if (!result.ok) {
      setError(result.message ?? 'فشلت العملية')
      return
    }
    if (successMessage) setNotice(successMessage)
    await router.invalidate()
  }

  async function save() {
    setBusy(true)
    setError(null)
    setNotice(null)
    const prepared =
      entity === 'content_table' || entity === 'distinction_table' ? tableValues(values) : values
    const result = await saveContentFn({
      data: { entity, unitId: unit.id, id: editingId, values: prepared },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice('تم الحفظ وإنشاء نسخة من هذا الإصدار.')
    setEditingId(result.data.id)
    await router.invalidate()
  }

  async function remove(row: CmsRow) {
    if (!window.confirm('سيتم حذف العنصر (مع إمكانية استرجاعه من النسخ). متابعة؟')) return
    setBusy(true)
    const removedId = String(row.id)
    const result = await deleteContentFn({ data: { entity, id: removedId } })
    if (result.ok && editingId === removedId) {
      startCreate()
    }
    await handleActionResult(result, 'تم الحذف الناعم.')
  }

  async function restoreRevision(revisionId: string) {
    if (!window.confirm('ستُستعاد هذه النسخة للمحتوى المحدد. متابعة؟')) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await restoreRevisionFn({ data: { revisionId } })
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice('تمت استعادة النسخة.')
      setEditingId(null)
      setValues(
        blank(
          entity,
          sectionRows[0]?.id ? String(sectionRows[0].id) : null,
          listFor(payload, entity).length,
        ),
      )
      await router.invalidate()
    } catch {
      setError('تعذرت استعادة النسخة الآن. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  const rows = listFor(payload, entity)
  const revisions = ((payload.revisions ?? []) as CmsRow[]).filter(
    (revision) =>
      revision.entity_table === CMS_TABLE_BY_ENTITY[entity] ||
      (entity === 'mindmap' && revision.entity_table === 'mindmaps'),
  )

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <UnitMetaCard
        unit={unit}
        busy={busy}
        onStart={() => {
          setBusy(true)
          setError(null)
          setNotice(null)
        }}
        onResult={handleActionResult}
      />

      <div className="flex flex-wrap gap-2">
        {CMS_ENTITY_LABELS.map((item) => (
          <button
            key={item.entity}
            type="button"
            onClick={() => {
              setEntity(item.entity)
              setEditingId(null)
              setValues(
                blank(
                  item.entity,
                  sectionRows[0]?.id ? String(sectionRows[0].id) : null,
                  listFor(payload, item.entity).length,
                ),
              )
              setNotice(null)
              setError(null)
            }}
            className={`min-h-12 rounded-[8px] border-2 px-3 text-[15px] font-semibold ${
              entity === item.entity
                ? 'border-primary bg-surface-soft text-primary'
                : 'border-border text-muted'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[20px]">{editingId ? 'تحرير عنصر' : 'عنصر جديد'}</h2>
              <div className="flex gap-2">
                <Button
                  tone="ghost"
                  size="sm"
                  aria-pressed={showPreview}
                  onClick={() => setShowPreview((value) => !value)}
                >
                  {showPreview ? 'إخفاء المعاينة' : 'معاينة'}
                </Button>
                <Button tone="secondary" size="sm" onClick={startCreate}>
                  عنصر جديد
                </Button>
              </div>
            </div>
            <EntityForm
              entity={entity}
              unitId={unit.id}
              editingId={editingId}
              values={values}
              setValues={setValues}
              sections={sectionRows}
              mindmap={(payload.mindmap as CmsRow | null) ?? null}
              mindmapNodes={(payload.mindmapNodes as CmsRow[]) ?? []}
              busy={busy}
              onMetaSaved={handleActionResult}
            />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void save()} disabled={busy}>
                {busy ? 'جارٍ الحفظ…' : 'حفظ'}
              </Button>
              {editingId ? (
                <Button tone="secondary" onClick={startCreate} disabled={busy}>
                  إلغاء التحرير
                </Button>
              ) : null}
            </div>
          </Card>

          {showPreview ? <ItemPreview entity={entity} values={values} /> : null}
        </div>

        <ItemsSidebar
          entity={entity}
          rows={rows}
          revisions={revisions}
          editingId={editingId}
          busy={busy}
          onEdit={(row) => openRow(entity, row)}
          onRemove={(row) => void remove(row)}
          onRestore={(revisionId) => void restoreRevision(revisionId)}
        />
      </div>
    </div>
  )
}
