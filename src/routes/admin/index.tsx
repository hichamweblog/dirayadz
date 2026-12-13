import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge, Card, SectionTitle } from '#/components/ui/primitives'
import { getAdminDashboardFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin/')({
  loader: () => getAdminDashboardFn(),
  component: AdminDashboard,
})

function AdminDashboard() {
  const result = Route.useLoaderData()

  if (!result.ok) {
    return (
      <Alert tone="danger" title="تعذّر تحميل لوحة التحكم">
        {result.message}
      </Alert>
    )
  }

  const data = result.data
  const cards = [
    { title: 'الحسابات', value: data.students, hint: 'إجمالي الطلاب المسجلين' },
    { title: 'الاشتراكات النشطة', value: data.activeSubscriptions, hint: 'اشتراك موسم مفعّل' },
    { title: 'طلبات بانتظار المراجعة', value: data.pendingOrders, hint: 'CCP / BaridiMob' },
    { title: 'بلاغات مفتوحة', value: data.openReports, hint: 'علمية أو تقنية' },
  ]

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[26px]">لوحة التحكم</h1>
          <p className="mt-1 text-[16px] text-muted">نظرة عامة على المحتوى والاشتراكات والطلبات.</p>
        </div>
        <Link to="/admin/units" className="font-semibold text-link underline">
          إدارة المحتوى
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.title}>
            <p className="text-[15px] text-muted">{card.title}</p>
            <p className="mt-1 font-heading text-[30px] font-extrabold text-primary tabular">
              {card.value}
            </p>
            <p className="mt-1 text-[15px] text-muted">{card.hint}</p>
          </Card>
        ))}
      </div>

      <Card>
        <SectionTitle title="الأكواد" hint="مخزون البطاقات المطبوعة والأكواد المفعّلة." />
        <div className="flex flex-wrap gap-2">
          <Badge>متاح: {data.vouchers.available}</Badge>
          <Badge tone="warning">محجوز: {data.vouchers.reserved}</Badge>
          <Badge tone="info">نشط: {data.vouchers.active}</Badge>
          <Badge tone="success">مستعمل: {data.vouchers.redeemed}</Badge>
          <Badge tone="danger">ملغى: {data.vouchers.revoked}</Badge>
        </div>
        <Link
          to="/admin/orders"
          className="mt-3 inline-block text-[15px] font-semibold text-link underline"
        >
          إدارة الطلبات والأكواد
        </Link>
      </Card>

      <Card>
        <SectionTitle title="الوحدات" hint="حالة النشر والإتاحة لكل وحدة." />
        <ul className="divide-y divide-border">
          {data.units.map((unit) => (
            <li key={unit.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-[16px]">
                <span className="tabular text-muted">
                  {String(unit.app_number).padStart(2, '0')}
                </span>{' '}
                — {unit.title_ar}
              </span>
              <span className="flex items-center gap-2">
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
                  className="text-[15px] font-semibold text-link underline"
                >
                  تحرير
                </Link>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
