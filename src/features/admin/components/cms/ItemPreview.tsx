import { Badge, Card } from '#/components/ui/primitives'
import { type CmsEntity, linesToStringMatrix } from '#/features/admin/logic/cms'
import { type FormState, field, text } from './form-state'

export function ItemPreview({ entity, values }: { entity: CmsEntity; values: FormState }) {
  return (
    <Card className="space-y-3 bg-surface-soft/50">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-semibold text-secondary">معاينة الطالب</p>
        <Badge>عرض تقريبي</Badge>
      </div>

      {(entity === 'lesson_block' || entity === 'memorization') && (
        <p className="lesson-prose whitespace-pre-line">{text(values, 'body') || '—'}</p>
      )}

      {entity === 'section' && (
        <div className="space-y-1">
          <h3 className="text-[20px] font-semibold">{text(values, 'title') || '—'}</h3>
          {text(values, 'intro') ? (
            <p className="text-[17px] text-muted">{text(values, 'intro')}</p>
          ) : null}
        </div>
      )}

      {entity === 'flashcard' && (
        <div className="space-y-3">
          <div className="rounded-[8px] bg-canvas p-3">
            <p className="text-[15px] font-semibold text-secondary">السؤال</p>
            <p className="lesson-prose mt-1">{text(values, 'front') || '—'}</p>
          </div>
          <div className="rounded-[8px] border border-border bg-canvas p-3">
            <p className="text-[15px] font-semibold text-secondary">الإجابة</p>
            <p className="lesson-prose mt-1">{text(values, 'back') || '—'}</p>
          </div>
        </div>
      )}

      {entity === 'religious_text' && (
        <figure className="rounded-[8px] border border-border bg-canvas p-4">
          <blockquote
            className={
              text(values, 'kind') === 'quran'
                ? 'quran-text'
                : text(values, 'kind') === 'hadith'
                  ? 'hadith-text'
                  : 'lesson-prose'
            }
          >
            {text(values, 'body') || '—'}
          </blockquote>
          <figcaption className="mt-2 text-center text-[15px] text-muted">
            {text(values, 'surah')} {text(values, 'reference')}
          </figcaption>
        </figure>
      )}

      {(entity === 'content_table' || entity === 'distinction_table') && (
        <PreviewTable entity={entity} values={values} />
      )}

      {entity === 'practice' && (
        <div className="space-y-2 rounded-[8px] bg-canvas p-4">
          <p className="lesson-prose">{text(values, 'prompt') || '—'}</p>
          {text(values, 'selectionMode') !== 'open' ? (
            <ul className="space-y-1">
              {((field(values, 'choices') as { id: string; body: string }[]) ?? []).map((c) => (
                <li key={c.id} className="rounded-[8px] border border-border px-3 py-2 text-[16px]">
                  {c.id}) {c.body || '—'}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      {entity === 'exam_question' && (
        <div className="space-y-2 rounded-[8px] bg-canvas p-4">
          {text(values, 'passage') ? (
            <p className="rounded-[8px] bg-surface-soft p-3 text-[16px] leading-7">
              {text(values, 'passage')}
            </p>
          ) : null}
          <p className="text-[18px] font-medium">{text(values, 'prompt') || '—'}</p>
        </div>
      )}

      {(entity === 'rule' || entity === 'benefit' || entity === 'mindmap') && (
        <div>
          <p className="text-[17px] font-semibold">{text(values, 'title') || '—'}</p>
          {text(values, 'body') ? (
            <p className="mt-1 text-[16px] leading-7 text-muted">{text(values, 'body')}</p>
          ) : null}
        </div>
      )}
    </Card>
  )
}

function withUniqueKeys<T>(items: T[], makeBase: (item: T) => string): { key: string; value: T }[] {
  const counts = new Map<string, number>()
  return items.map((value) => {
    const base = makeBase(value)
    const count = (counts.get(base) ?? 0) + 1
    counts.set(base, count)
    return { key: count === 1 ? base : `${base}#${count}`, value }
  })
}

function PreviewTable({ entity, values }: { entity: CmsEntity; values: FormState }) {
  const headers = withUniqueKeys(
    ((field(values, entity === 'content_table' ? 'header' : 'columns') as string[]) ?? []).filter(
      Boolean,
    ),
    (h) => `h-${h}`,
  )
  const rows = withUniqueKeys(
    linesToStringMatrix((field(values, 'rows') as string[]) ?? []),
    (r) => `r-${r.join('|')}`,
  )

  return (
    <div className="overflow-x-auto rounded-[8px] border border-border bg-canvas">
      <p className="bg-surface-soft px-3 py-2 text-[16px] font-semibold">
        {text(values, 'title') || 'جدول'}
      </p>
      <table className="w-full border-collapse text-start text-[15px]">
        {headers.length ? (
          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header.key} scope="col" className="border-b border-border px-3 py-2">
                  {header.value}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {withUniqueKeys(row.value, (cell) => `${row.key}-${cell}`).map((cell) => (
                <td key={cell.key} className="border-b border-border px-3 py-2">
                  {cell.value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
