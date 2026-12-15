import { Link } from '@tanstack/react-router'
import { Alert } from '#/components/ui/primitives'
import { algiersDayKey, daysUntil, formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'
import { canEnroll, orderStep } from '../logic/checkout'
import { ORDER_STATUS_LABELS } from '../logic/order'
import type { getSubscriptionPageFn } from '../server/billing.fns'
import { Checkout } from './Checkout'
import { OrderListCard } from './OrderListCard'
import { RedeemCode } from './RedeemCode'

type Page = Extract<Awaited<ReturnType<typeof getSubscriptionPageFn>>, { ok: true }>['data']

export function SubscriptionPanel({ data }: { data: Page }) {
  return (
    <div className="space-y-8">
      {data.season ? (
        <SeasonPanel data={data} />
      ) : (
        <Alert title="بين موسمين">
          لا يوجد موسم نشط. يبقى حسابك وسجل طلباتك محفوظين. يمكنك الاشتراك عند فتح الموسم التالي.
        </Alert>
      )}
      {(data.pastPasses.length > 0 || data.pastOrders.length > 0) && (
        <details className="border-y-2 border-border py-2 text-base">
          <summary className="py-3 font-semibold text-link">سجل المواسم السابقة</summary>
          {data.pastPasses.map((p) => (
            <p key={p.id}>
              اشتراك من {formatArabicDate(p.starts_at)} إلى {formatArabicDate(p.ends_at)}
            </p>
          ))}
          {data.pastOrders.length > 0 && (
            <h2 className="mt-4 text-xl">آخر الطلبات السابقة (حتى 30)</h2>
          )}
          <ul className="divide-y divide-border-soft">
            {data.pastOrders.map((o) => (
              <li key={o.id} className="flex flex-wrap justify-between gap-2 py-3">
                <bdi>{o.reference}</bdi>
                <span>{formatArabicDate(o.created_at)}</span>
                <span>{o.amount_dzd + o.delivery_fee_dzd} دج</span>
                <span>{ORDER_STATUS_LABELS[o.status]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <footer className="flex flex-wrap items-center gap-4 text-base">
        <Link to="/account" className="inline-flex min-h-12 items-center text-link underline">
          الحساب والدعم
        </Link>
        {SUPPORT_LINKS.email && (
          <a className="text-link underline" href={`mailto:${SUPPORT_LINKS.email}`}>
            تواصل بالبريد الإلكتروني
          </a>
        )}
        <Link to="/terms" className="text-link underline">
          الشروط
        </Link>
        <Link to="/privacy" className="text-link underline">
          الخصوصية
        </Link>
      </footer>
    </div>
  )
}

function SeasonPanel({ data }: { data: Exclude<Page, { season: null }> }) {
  const { season, subscription, plan, orders, payment, userId, pastPasses } = data
  const active = !!subscription?.isActive
  const expired = season.endsOn < algiersDayKey()
  const pending = orders.find((o) =>
    ['upload', 'review', 'delivery', 'activate', 'card', 'verify'].includes(orderStep(o)),
  )
  const renewing = pastPasses.length > 0
  const canBuy = plan && canEnroll(season, plan.priceDzd) && !active && !pending
  const list = (
    <OrderListCard
      key={orders[0]?.id}
      orders={orders}
      payment={payment}
      userId={userId}
      expired={expired}
      hasActiveSubscription={active}
    />
  )
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
        <section className="rounded-card border-2 border-text bg-secondary-soft p-5 shadow-hard-sm">
          <p className="text-base font-semibold text-secondary">{season.nameAr}</p>
          <h2 aria-live="polite" className="mt-2 text-2xl">
            {active
              ? renewing
                ? '✓ اشتراكك للموسم الجديد نشط'
                : '✓ اشتراكك نشط'
              : expired || subscription
                ? subscription
                  ? 'انتهت صلاحية الاشتراك'
                  : 'انتهى الموسم'
                : pending
                  ? 'تابع طلبك لإتمام الاشتراك'
                  : renewing
                    ? 'جدّد للموسم الجديد'
                    : 'الوصول المجاني'}
          </h2>
          {subscription && (
            <p className="mt-2 text-base">
              تاريخ التفعيل: {formatArabicDate(subscription.startsAt)}
            </p>
          )}
          <p className="text-base">
            نهاية {subscription ? 'الاشتراك' : 'الموسم'}:{' '}
            {formatArabicDate(subscription?.endsAt ?? season.endsOn)}
          </p>
          {subscription?.isActive && (
            <>
              <p className="text-base">
                الأيام المتبقية: {Math.max(0, daysUntil(subscription.endsAt))}
              </p>
              <Link
                to="/units"
                className="mt-3 inline-flex min-h-[52px] items-center rounded-control border-2 border-text bg-primary px-5 text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
              >
                متابعة التعلّم
              </Link>
            </>
          )}
        </section>
        {!active && !pending && !canBuy && (
          <Alert title="الشراء غير متاح الآن">
            يمكنك متابعة طلباتك هنا والاشتراك عند فتح التسجيل.
          </Alert>
        )}
        {list}
        {canBuy && plan && (
          <Checkout
            key={`${plan.id}:${plan.priceDzd}:${plan.deliveryFeeDzd}`}
            plan={plan}
            payment={payment}
            renewing={renewing}
          />
        )}
      </div>
      <aside className="min-w-0 space-y-5">
        {!active && !expired && <RedeemCode />}
        <div className="space-y-2 rounded-card border-2 border-border bg-surface p-4 text-base leading-8 text-muted">
          <h2 className="text-xl text-text">اشتراك موسم البكالوريا</h2>
          <p>بعد التفعيل، تفتح جميع الوحدات المنشورة مع الدروس والمراجعة والتدريب والامتحان.</p>
          <p>
            لا تجديد تلقائي. اشترك من حسابك نفسه عند فتح الموسم التالي. يبدأ تقدّم جديد وتُحفظ بيانات
            الموسم السابق في الأرشيف.
          </p>
        </div>
      </aside>
    </div>
  )
}
