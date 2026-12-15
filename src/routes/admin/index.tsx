import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Card, SectionTitle } from '#/components/ui/primitives'
import { getAdminDashboardFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin/')({
  loader: () => getAdminDashboardFn(),
  component: Dashboard,
})
function Dashboard() {
  const result = Route.useLoaderData()
  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>
  const d = result.data
  const drafts = d.units.filter((u) => u.status === 'draft')
  const row =
    'flex min-h-14 flex-wrap items-center justify-between gap-3 py-3 font-semibold text-link hover:underline'
  return (
    <div className="space-y-6">
      <h1 className="text-chapter">نظرة عامة</h1>
      <Card>
        <SectionTitle title="يحتاج إلى متابعتك" />
        <div className="divide-y divide-border-soft">
          <Link to="/admin/orders" search={{ status: 'pending_review' }} className={row}>
            وصولات بانتظار المطابقة <span>{d.pendingOrders} ←</span>
          </Link>
          <Link
            to="/admin/orders"
            search={{ method: 'cod', status: 'awaiting_payment' }}
            className={row}
          >
            طلبات التوصيل الجديدة <span>فتح الطابور ←</span>
          </Link>
          <Link to="/admin/reports" className={row}>
            بلاغات مفتوحة <span>{d.openReports} ←</span>
          </Link>
          <Link to="/admin/questions" search={{ status: 'draft' }} className={row}>
            مسودات الأسئلة <span>مراجعة ←</span>
          </Link>
        </div>
      </Card>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <SectionTitle
            title="المنهج"
            hint={`${d.units.filter((u) => u.status === 'published').length} وحدة منشورة · ${drafts.length} مسودة`}
          />
          {drafts.slice(0, 4).map((u) => (
            <Link className={row} key={u.id} to="/admin/units/$unitId" params={{ unitId: u.id }}>
              {u.title_ar}
            </Link>
          ))}
          <Link className={row} to="/admin/units">
            إدارة كل الوحدات ←
          </Link>
        </Card>
        <section className="divide-y divide-border-soft px-3">
          <Link className={row} to="/admin/students">
            الحسابات المسجّلة <span>{d.students}</span>
          </Link>
          <Link className={row} to="/admin/subscriptions">
            الاشتراكات النشطة <span>{d.activeSubscriptions}</span>
          </Link>
          <Link className={row} to="/admin/vouchers">
            مخزون الأكواد{' '}
            <span>
              {d.vouchers.available} متاح · {d.vouchers.reserved} محجوز
            </span>
          </Link>
          <Link className={row} to="/admin/audit">
            سجل العمليات والتحليلات ←
          </Link>
        </section>
      </div>
    </div>
  )
}
