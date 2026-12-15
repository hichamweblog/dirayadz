import { withUniqueKeys } from '#/features/learning/logic/book-parser'
import type { ContentTable, DistinctionTable } from '#/features/learning/server/lesson.fns'
import { InlineFormattedText } from './BookSegments'

export function LessonContentTableCard({ table }: { table: ContentTable }) {
  const displayTitle =
    table.title && !table.title.startsWith('القسم ')
      ? table.title
      : table.isComparison
        ? 'جدول الموازنة والمقارنة'
        : 'مخطط تلخيصي منظم'

  const keyedHeaders = withUniqueKeys(table.header, (col) => `${table.id}-h-${col}`)
  const keyedRows = withUniqueKeys(table.rows, (row) => `${table.id}-r-${row.join('|')}`)

  return (
    <div className="overflow-hidden rounded-card border-2 border-border bg-surface">
      <div className="border-b-2 border-border bg-surface-soft px-4 py-2.5">
        <p className="text-[17px] font-bold text-primary">{displayTitle}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-start text-[16px]">
          <thead className="bg-primary text-on-primary">
            <tr>
              {keyedHeaders.map((col) => (
                <th key={col.key} className="px-3.5 py-2.5 font-semibold">
                  {col.value}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {keyedRows.map((row, rowIndex) => (
              <tr key={row.key} className={rowIndex % 2 === 1 ? 'bg-surface-soft/45' : ''}>
                {withUniqueKeys(row.value, (cell) => `${row.key}-${cell}`).map((cell) => (
                  <td key={cell.key} className="px-3.5 py-2.5 leading-8">
                    <InlineFormattedText text={cell.value} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function LessonDistinctionTableCard({ table }: { table: DistinctionTable }) {
  const keyedColumns = withUniqueKeys(table.columns, (col) => `${table.id}-dc-${col}`)
  const keyedRows = withUniqueKeys(
    table.rows,
    (row) => `${table.id}-dr-${Object.values(row).join('|')}`,
  )

  return (
    <div className="space-y-3 rounded-card border-2 border-border bg-surface p-4">
      <h4 className="text-[18px] font-bold text-primary">{table.title}</h4>
      <div className="overflow-x-auto rounded-control border-2 border-border">
        <table className="w-full border-collapse text-start text-[16px]">
          <thead className="bg-surface-soft text-text">
            <tr>
              {keyedColumns.map((col) => (
                <th key={col.key} className="border-b-2 border-border px-3.5 py-2.5 font-bold">
                  {col.value}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {keyedRows.map((row, rowIndex) => (
              <tr key={row.key} className={rowIndex % 2 === 1 ? 'bg-surface-soft/35' : ''}>
                {keyedColumns.map((col, colIndex) => (
                  <td key={`${row.key}-${col.key}`} className="px-3.5 py-2.5 leading-8">
                    <InlineFormattedText
                      text={row.value[`col_${colIndex + 1}`] ?? row.value[col.value] ?? '—'}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.goldenRule ? (
        <div className="rounded-control border-2 border-warning bg-warning-soft px-3.5 py-2.5 text-[16px] leading-8 text-text">
          <strong className="font-bold text-warning">القاعدة الذهبية للتمييز: </strong>
          {table.goldenRule}
        </div>
      ) : null}
    </div>
  )
}
