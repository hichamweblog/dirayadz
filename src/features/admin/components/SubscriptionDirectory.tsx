import { getRouteApi, Link } from '@tanstack/react-router'
import { Alert, Badge, Field, inputClass } from '#/components/ui/primitives'
import { formatArabicDate } from '#/lib/dates'
import { passFilter } from '../logic/queues'
import { Pagination } from './Pagination'

const route = getRouteApi('/admin/subscriptions')
const states = { active: 'نشط', expired: 'منتهٍ', inactive: 'غير نشط' }
const sources = {
  ccp: 'CCP',
  baridimob: 'BaridiMob',
  cod: 'بطاقة التوصيل',
  voucher: 'كود',
  promo: 'ترويجي',
  manual: 'يدوي',
}
export function SubscriptionDirectory() {
  const result = route.useLoaderData()
  const filters = route.useSearch()
  const navigate = route.useNavigate()
  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>
  const { seasons, rows, total } = result.data
  function change(key: 'state' | 'season', value: string) {
    void navigate({ search: passFilter.parse({ ...filters, [key]: value || undefined, page: 1 }) })
  }
  return (
    <section className="space-y-5">
      <h1 className="text-chapter">سجل الاشتراكات</h1>
      <p>
        لكل موسم سجل مستقل.{' '}
        <Link
          to="/admin/orders"
          search={{ status: 'pending_review' }}
          className="text-link underline"
        >
          مراجعة طلبات الدفع المعلّقة ←
        </Link>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="الموسم">
          <select
            value={filters.season ?? ''}
            onChange={(e) => change('season', e.target.value)}
            className={inputClass}
          >
            <option value="">كل المواسم</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_ar}
              </option>
            ))}
          </select>
        </Field>
        <Field label="الحالة">
          <select
            value={filters.state ?? ''}
            onChange={(e) => change('state', e.target.value)}
            className={inputClass}
          >
            <option value="">كل الحالات</option>
            {Object.entries(states).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <ul className="divide-y divide-border-soft rounded-card border-2 border-border bg-surface px-4">
        {rows.map((r) => (
          <li
            key={r.id}
            className="grid items-center gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto]"
          >
            <div>
              <bdi className="break-all">{r.email ?? '—'}</bdi>
              <p className="text-muted">
                {r.season} · <bdi>{sources[r.source]}</bdi>
              </p>
            </div>
            <p>
              من {formatArabicDate(r.start)}
              <br />
              إلى {formatArabicDate(r.end)}
            </p>
            <div>
              <Badge tone={r.state === 'active' ? 'success' : 'neutral'}>{states[r.state]}</Badge>
            </div>
          </li>
        ))}
        {!rows.length && <li className="py-5">لا توجد اشتراكات مطابقة.</li>}
      </ul>
      <Pagination
        total={total}
        page={filters.page}
        onChange={(page) => void navigate({ search: { ...filters, page } })}
      />
    </section>
  )
}
