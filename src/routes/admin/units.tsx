import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge, Card, SectionTitle } from '#/components/ui/primitives'
import { getAdminDashboardFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin/units')({
  loader: () => getAdminDashboardFn(),
  component: AdminUnitsPage,
})

function AdminUnitsPage() {
  const result = Route.useLoaderData()

  if (!result.ok) {
    return <Alert tone="danger">{result.message}</Alert>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px]">المحتوى العلمي</h1>
        <p className="mt-1 text-[16px] text-muted">
          تحرير الوحدات وأقسام الدرس والبطاقات والتدريبات وأسئلة الامتحان مع حفظ نسخ قابلة
          للاسترجاع.
        </p>
      </header>

      <Card>
        <SectionTitle title="الوحدات" hint="كل حفظ يحرّر المحتوى فوراً ويكتب نسخة سابقة." />
        <ul className="divide-y divide-border">
          {result.data.units.map((unit) => (
            <li key={unit.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="text-[17px] font-semibold">
                  <span className="tabular text-muted">
                    {String(unit.app_number).padStart(2, '0')}
                  </span>{' '}
                  {unit.title_ar}
                </p>
                <p className="text-[15px] text-muted">
                  <bdi dir="ltr">{unit.id}</bdi>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unit.is_free ? <Badge tone="success">مجانية</Badge> : <Badge>مدفوعة</Badge>}
                <Badge tone={unit.status === 'published' ? 'info' : 'warning'}>
                  {unit.status === 'published'
                    ? 'منشورة'
                    : unit.status === 'draft'
                      ? 'مسودة'
                      : 'مؤرشفة'}
                </Badge>
                <Link
                  to="/admin/units/$unitId"
                  params={{ unitId: unit.id }}
                  className="inline-flex min-h-12 items-center rounded-[8px] border-2 border-control-border px-3 text-[15px] font-semibold text-link"
                >
                  تحرير المحتوى
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
