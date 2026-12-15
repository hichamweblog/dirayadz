import { formats, origin, origins } from '../logic/path'

export function Attribution({
  format,
  year,
  source,
  draft,
}: {
  format: keyof typeof formats
  year?: number | null
  source?: string | null
  draft?: boolean
}) {
  return (
    <div className="space-y-1 text-base leading-7">
      <p className="font-semibold text-secondary">
        {draft ? 'مسودة · ' : null}
        {formats[format]} {year ?? ''} · {origins[origin(source)]}
      </p>
      {format === 'bac' ? <p className="text-muted">لم يُتحقّق من مطابقته للموضوع الرسمي.</p> : null}
      {source ? (
        <details>
          <summary className="inline-flex min-h-12 cursor-pointer items-center text-link underline">
            عرض مرجع المحتوى
          </summary>
          <p className="break-words text-muted">
            المرجع المسجّل: <bdi>{source}</bdi>
          </p>
        </details>
      ) : null}
    </div>
  )
}
