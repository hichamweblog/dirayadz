import { Button, Field, inputClass } from '#/components/ui/primitives'
import { gridToRowLines, normalizeEditableGrid } from '#/features/admin/logic/wysiwyg'
import { withUniqueKeys } from '#/features/learning/logic/book-parser'
import { useEditorialForm } from '../../hooks/use-editor-drafts'
import { type CmsRow, type FormState, field, text } from './form-state'
import { ItemVisibilityActions } from './ItemVisibilityActions'

export function InlineTableGridEditor({
  entity,
  editingId,
  initialValues,
  sections,
  busy,
  onSave,
  onToggleVisibility,
  onDelete,
  onCancel,
}: {
  entity: 'content_table' | 'distinction_table'
  editingId: string | null
  initialValues: FormState
  sections: CmsRow[]
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onToggleVisibility?: () => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(entity, editingId, initialValues, onCancel)
  const colKey = entity === 'content_table' ? 'header' : 'columns'
  const rawCols = (field(values, colKey) as string[]) ?? []
  const rawRows = (field(values, 'rows') as string[]) ?? []
  const { columns, grid } = normalizeEditableGrid(rawCols, rawRows)
  const isHidden = text(values, 'status') === 'archived'

  const update = (key: string, nextVal: unknown) => setValues({ ...values, [key]: nextVal })

  function syncGrid(nextCols: string[], nextGrid: string[][]) {
    setValues({
      ...values,
      [colKey]: nextCols,
      rows: gridToRowLines(nextGrid),
    })
  }

  function updateColTitle(colIdx: number, title: string) {
    const nextCols = columns.map((c, i) => (i === colIdx ? title : c))
    syncGrid(nextCols, grid)
  }

  function updateCell(rowIdx: number, colIdx: number, val: string) {
    const nextGrid = grid.map((r, rIdx) =>
      rIdx === rowIdx ? r.map((c, cIdx) => (cIdx === colIdx ? val : c)) : r,
    )
    syncGrid(columns, nextGrid)
  }

  function addColumn() {
    if (columns.length >= 8) return
    syncGrid(
      [...columns, `العمود ${columns.length + 1}`],
      grid.map((row) => [...row, '']),
    )
  }

  function removeColumn(colIdx: number) {
    if (columns.length <= 1) return
    syncGrid(
      columns.filter((_, i) => i !== colIdx),
      grid.map((row) => row.filter((_, i) => i !== colIdx)),
    )
  }

  function addRow() {
    syncGrid(columns, [...grid, Array.from({ length: columns.length }, () => '')])
  }

  function removeRow(rowIdx: number) {
    if (grid.length <= 1) return
    syncGrid(
      columns,
      grid.filter((_, i) => i !== rowIdx),
    )
  }

  const keyedColumns = withUniqueKeys(columns, (col) => `hdr-${col}`)
  const keyedRows = withUniqueKeys(grid, (row) => `row-${row.join('|')}`)

  return (
    <div className="space-y-4 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border pb-3">
        <h4 className="text-[18px] font-bold text-primary">
          {entity === 'content_table' ? 'تعديل الجدول مباشرة' : 'تعديل جدول الفروق والتمييز'}
        </h4>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" tone="secondary" onClick={addColumn} disabled={columns.length >= 8}>
            + عمود
          </Button>
          <Button size="sm" tone="secondary" onClick={addRow}>
            + صف
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Field label="عنوان الجدول">
          <input
            className={inputClass}
            value={text(values, 'title')}
            onChange={(event) => update('title', event.target.value)}
            placeholder="عنوان واضح للجدول"
          />
        </Field>
        <Field label="العنصر المرتبط">
          <select
            className={inputClass}
            value={text(values, 'sectionId')}
            onChange={(event) => update('sectionId', event.target.value || null)}
          >
            <option value="">المدخل العام / بدون قسم</option>
            {sections.map((section) => (
              <option key={String(section.id)} value={String(section.id)}>
                {String(section.title ?? section.id)}
              </option>
            ))}
          </select>
        </Field>
        {entity === 'content_table' ? (
          <Field label="موضع العرض">
            <select
              className={inputClass}
              value={text(values, 'tableType') || 'structured_content'}
              onChange={(event) => update('tableType', event.target.value)}
            >
              <option value="structured_content">داخل الدرس</option>
              <option value="memorization_summary">ملخص الحفظ السريع</option>
              <option value="comparison_matrix">مصفوفة مقارنة</option>
            </select>
          </Field>
        ) : (
          <Field label="الحالة">
            <select
              className={inputClass}
              value={text(values, 'status') || 'published'}
              onChange={(event) => update('status', event.target.value)}
            >
              <option value="published">منشور</option>
              <option value="draft">مسودة</option>
              <option value="archived">مؤرشف</option>
            </select>
          </Field>
        )}
      </div>

      <div className="overflow-x-auto rounded-control border-2 border-border">
        <table className="w-full border-collapse text-start text-[15px]">
          <thead className="bg-surface-soft">
            <tr>
              {keyedColumns.map((col, colIdx) => (
                <th key={col.key} className="min-w-[160px] border border-border-soft p-2">
                  <div className="flex items-center gap-1">
                    <input
                      aria-label={`رأس العمود ${colIdx + 1}`}
                      className="w-full rounded-control border-2 border-control-border bg-surface px-2 py-1.5 text-[15px] font-bold text-primary"
                      value={col.value}
                      onChange={(event) => updateColTitle(colIdx, event.target.value)}
                    />
                    {columns.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeColumn(colIdx)}
                        title="حذف العمود"
                        className="rounded-control px-1.5 py-1 text-[14px] font-bold text-danger hover:bg-danger-soft"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                </th>
              ))}
              <th className="w-12 border border-border-soft p-2 text-center text-muted">صف</th>
            </tr>
          </thead>
          <tbody>
            {keyedRows.map((row, rowIdx) => (
              <tr key={row.key} className="align-top">
                {keyedColumns.map((col, colIdx) => (
                  <td key={`${row.key}-${col.key}`} className="border border-border-soft p-1.5">
                    <textarea
                      rows={2}
                      aria-label={`صف ${rowIdx + 1} عمود ${colIdx + 1}`}
                      className="w-full rounded-control border-2 border-border bg-surface px-2 py-1.5 text-[15px] leading-7 focus:border-primary"
                      value={row.value[colIdx] ?? ''}
                      onChange={(event) => updateCell(rowIdx, colIdx, event.target.value)}
                    />
                  </td>
                ))}
                <td className="border border-border-soft p-1.5 text-center">
                  {grid.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeRow(rowIdx)}
                      title="حذف الصف"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-control text-[16px] font-bold text-danger hover:bg-danger-soft"
                    >
                      ×
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {entity === 'distinction_table' ? (
        <Field label="القاعدة الذهبية للتمييز (اختياري)">
          <textarea
            rows={2}
            className={inputClass}
            value={text(values, 'goldenRule')}
            onChange={(event) => update('goldenRule', event.target.value || null)}
          />
        </Field>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="الحالة">
            <select
              className={inputClass}
              value={text(values, 'status') || 'published'}
              onChange={(event) => update('status', event.target.value)}
            >
              <option value="published">منشور</option>
              <option value="draft">مسودة</option>
              <option value="archived">مؤرشف</option>
            </select>
          </Field>
          <Field label="الترتيب">
            <input
              type="number"
              className={inputClass}
              value={Number(values.position ?? 0)}
              onChange={(event) => update('position', Number(event.target.value))}
            />
          </Field>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ الجدول'}
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId ? (
          <ItemVisibilityActions
            hidden={isHidden}
            busy={busy}
            hideLabel="إخفاء الجدول"
            showLabel="إظهار الجدول"
            deleteLabel="حذف الجدول"
            onToggleVisibility={onToggleVisibility ? () => void onToggleVisibility() : undefined}
            onDelete={onDelete ? () => void onDelete() : undefined}
          />
        ) : null}
      </div>
    </div>
  )
}
