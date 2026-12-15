import { Button } from '#/components/ui/primitives'
import { pageSize } from '../logic/queues'

export function Pagination({
  total,
  page = 1,
  onChange,
  disabled,
}: {
  total: number
  page?: number
  onChange: (page: number) => void
  disabled?: boolean
}) {
  return (
    <nav
      aria-label="صفحات النتائج"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-base"
    >
      <Button
        tone="secondary"
        size="sm"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        السابق
      </Button>
      <span role="status">
        {total} نتيجة · صفحة {page} من {Math.max(page, Math.ceil(total / pageSize))}
      </span>
      <Button
        tone="secondary"
        size="sm"
        disabled={disabled || page * pageSize >= total}
        onClick={() => onChange(page + 1)}
      >
        التالي
      </Button>
    </nav>
  )
}
