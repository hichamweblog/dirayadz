import { useMemo, useState } from 'react'
import { Badge, Card, inputClass } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { type CmsRow, labelFor } from './form-state'

export function ItemsSidebar({
  entity,
  rows,
  revisions,
  editingId,
  busy,
  onEdit,
  onRemove,
  onRestore,
}: {
  entity: CmsEntity
  rows: CmsRow[]
  revisions: CmsRow[]
  editingId: string | null
  busy: boolean
  onEdit: (row: CmsRow) => void
  onRemove: (row: CmsRow) => void
  onRestore: (revisionId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published' | 'archived'>(
    'all',
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ar-DZ')
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false
      if (!q) return true
      const title = labelFor(entity, row).toLocaleLowerCase('ar-DZ')
      const id = String(row.id ?? '').toLowerCase()
      return title.includes(q) || id.includes(q)
    })
  }, [entity, rows, query, statusFilter])

  const hasStatus = rows.some((row) => typeof row.status === 'string')

  return (
    <Card className="space-y-3">
      <h2 className="text-[20px]">
        العناصر ({filtered.length}
        {filtered.length !== rows.length ? ` / ${rows.length}` : ''})
      </h2>

      <div className="space-y-2">
        <input
          type="search"
          aria-label="تصفية العناصر"
          className={inputClass}
          placeholder="ابحث بالنص أو المعرّف..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {hasStatus ? (
          <select
            aria-label="تصفية حسب الحالة"
            className={inputClass}
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as 'all' | 'draft' | 'published' | 'archived')
            }
          >
            <option value="all">كل الحالات</option>
            <option value="draft">مسودة</option>
            <option value="published">منشور</option>
            <option value="archived">مؤرشف</option>
          </select>
        ) : null}
      </div>

      <ul className="max-h-[480px] divide-y divide-border overflow-y-auto">
        {filtered.map((row) => {
          const id = String(row.id)
          const selected = editingId === id
          return (
            <li
              key={id}
              className={`space-y-1 py-2 ${selected ? 'rounded-[8px] bg-surface-soft px-2' : ''}`}
            >
              <p className="text-[15px] leading-7">{labelFor(entity, row)}</p>
              <p className="text-[15px] text-muted" dir="ltr">
                <bdi>{id}</bdi>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {row.status ? (
                  <Badge tone={row.status === 'published' ? 'info' : 'warning'}>
                    {String(row.status)}
                  </Badge>
                ) : null}
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-link underline"
                  onClick={() => onEdit(row)}
                >
                  تحرير
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-danger underline"
                  onClick={() => onRemove(row)}
                >
                  حذف
                </button>
              </div>
            </li>
          )
        })}
        {filtered.length === 0 ? (
          <li className="py-3 text-[15px] text-muted">لا توجد عناصر مطابقة.</li>
        ) : null}
      </ul>

      {revisions.length ? (
        <div className="border-t border-border pt-2">
          <p className="text-[15px] font-semibold text-muted">آخر نسخ هذا النوع</p>
          <ul className="space-y-1">
            {revisions.slice(0, 8).map((revision) => (
              <li
                key={String(revision.id)}
                className="flex flex-wrap items-center justify-between gap-2 py-1 text-[15px] text-muted"
              >
                <span>
                  {String(revision.action)} — <bdi dir="ltr">{String(revision.entity_id)}</bdi>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex min-h-12 items-center px-2 font-semibold text-link underline disabled:opacity-60"
                  onClick={() => onRestore(String(revision.id))}
                >
                  استعادة
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}
