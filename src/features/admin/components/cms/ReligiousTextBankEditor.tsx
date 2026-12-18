import { useEffect, useMemo, useState } from 'react'
import { Button, Card } from '#/components/ui/primitives'
import type { CmsRow, FormState } from '#/features/admin/components/cms/form-state'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { toReligiousTexts } from '#/features/admin/logic/wysiwyg'
import type { DeleteEntityFn, VisibilityToggleFn } from './ItemVisibilityActions'
import { InlineSimpleItemCard } from './LessonWysiwygItem'

export function ReligiousTextBankEditor({
  texts,
  busy,
  focusItemId,
  onSave,
  onDelete,
  onToggleVisibility,
}: {
  texts: CmsRow[]
  busy: boolean
  focusItemId: string | null
  onSave: (
    entity: Extract<CmsEntity, 'religious_text'>,
    id: string | null,
    values: FormState,
  ) => Promise<string | null>
  onDelete: DeleteEntityFn
  onToggleVisibility?: VisibilityToggleFn
}) {
  const [activeId, setActiveId] = useState<string | null | undefined>(undefined)
  const items = useMemo(() => toReligiousTexts(texts), [texts])

  useEffect(() => {
    if (focusItemId && items.some((item) => item.id === focusItemId)) {
      setActiveId(focusItemId)
    }
  }, [focusItemId, items])

  async function save(id: string | null, values: FormState) {
    const savedId = await onSave('religious_text', id, values)
    if (savedId) setActiveId(undefined)
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-extrabold text-primary">بنك النصوص والشواهد</h2>
          <p className="mt-1 text-[15px] leading-7 text-muted">
            إدارة مستقلة للمراجع؛ لا تظهر هذه العناصر في فهرس شرح «افهم».
          </p>
        </div>
        <Button
          size="sm"
          tone="secondary"
          disabled={busy || activeId !== undefined}
          onClick={() => setActiveId(null)}
        >
          + نص أو شاهد
        </Button>
      </div>

      {activeId === null ? (
        <InlineSimpleItemCard
          entity="religious_text"
          item={{ id: 'new-text', body: '' }}
          rawRow={null}
          isEditing
          busy={busy}
          onStartEdit={() => {}}
          onSave={(values) => save(null, values)}
          onCancel={() => setActiveId(undefined)}
        />
      ) : null}

      {items.length === 0 && activeId !== null ? (
        <p className="rounded-control border-2 border-border-soft bg-surface-soft p-3 text-[15px] text-muted">
          لا توجد نصوص أو شواهد في هذا البنك بعد.
        </p>
      ) : null}

      <div className="space-y-3">
        {items.map((item, index) => {
          const rawRow = texts.find((row) => String(row.id) === item.id) ?? null
          const hidden = rawRow?.status === 'archived'
          return (
            <details
              key={item.id}
              open={activeId === item.id}
              onToggle={(event) => setActiveId(event.currentTarget.open ? item.id : undefined)}
              className="rounded-control border-2 border-border"
            >
              <summary className="min-h-12 cursor-pointer bg-surface-soft px-3 py-2.5 text-[16px] font-semibold leading-7">
                <span className="line-clamp-2">{item.body || `نص شرعي ${index + 1}`}</span>
              </summary>
              <div className="border-t-2 border-border-soft p-3">
                <InlineSimpleItemCard
                  entity="religious_text"
                  item={{ id: item.id, body: item.body, textObj: item }}
                  rawRow={rawRow}
                  isEditing={activeId === item.id}
                  busy={busy}
                  onStartEdit={() => setActiveId(item.id)}
                  onSave={(values) => save(item.id, values)}
                  onToggleVisibility={
                    onToggleVisibility
                      ? () => void onToggleVisibility('religious_text', item.id, hidden)
                      : undefined
                  }
                  onDelete={async () => {
                    if (await onDelete('religious_text', item.id)) setActiveId(undefined)
                  }}
                  onCancel={() => setActiveId(undefined)}
                />
              </div>
            </details>
          )
        })}
      </div>
    </Card>
  )
}
