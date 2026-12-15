import { Link } from '@tanstack/react-router'
import { type QualityInput, qualityIssues, reasons } from '../../logic/content-quality'

export function QualityPanel({ unitId, data }: { unitId: string; data: QualityInput }) {
  const issues = qualityIssues(data)
  return (
    <details className="rounded-card border-2 border-border bg-surface p-4">
      <summary className="min-h-12 cursor-pointer py-3 text-lg font-semibold text-link">
        جودة المحتوى · {issues.length} ملاحظة
      </summary>
      <p className="text-muted">
        تشمل المراجعة المسودات. راجع أصل كل سؤال منسوب إلى البكالوريا قبل نشره، فالسنة وحدها لا تثبت
        المصدر.
      </p>
      {Object.entries(reasons).map(([reason, title]) => {
        const group = issues.filter((i) => i.reason === reason)
        return group.length ? (
          <details key={reason} className="border-b border-border-soft">
            <summary className="min-h-12 cursor-pointer py-3">
              {title} ({group.length})
            </summary>
            <div className="flex flex-wrap gap-2">
              {group.map((i) => (
                <Link
                  key={`${i.entity}:${i.id}`}
                  preload={false}
                  to="/admin/units/$unitId"
                  params={{ unitId }}
                  search={{ entity: i.entity, itemId: i.id }}
                  className="inline-flex min-h-12 items-center break-all text-link underline"
                >
                  <bdi>{i.id}</bdi>
                </Link>
              ))}
            </div>
          </details>
        ) : null
      })}
    </details>
  )
}
