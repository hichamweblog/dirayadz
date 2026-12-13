import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge } from '#/components/ui/primitives'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { RedeemCode } from '#/features/billing/components/RedeemCode'
import { SubscriptionPanel } from '#/features/billing/components/SubscriptionPanel'
import { getSubscriptionPageFn } from '#/features/billing/server/billing.fns'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/_app/account/subscription')({
  loader: async () => {
    const [session, page] = await Promise.all([getAuthSessionFn(), getSubscriptionPageFn()])
    return { session, page }
  },
  component: SubscriptionPage,
})

function SubscriptionPage() {
  const { session, page } = Route.useLoaderData()

  return (
    <div className="space-y-5">
      <Link to="/account" className="text-[15px] font-semibold text-link underline">
        حسابي
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[27px]">الاشتراك والدفع</h1>
          <p className="mt-1 text-[17px] text-muted">{page.ok ? page.data.season.nameAr : ''}</p>
        </div>
        {page.ok && page.data.subscription?.isActive ? (
          <Badge tone="success">نشط حتى {formatArabicDate(page.data.subscription.endsAt)}</Badge>
        ) : (
          <Badge tone="warning">غير مفعّل</Badge>
        )}
      </header>

      {!page.ok ? (
        <Alert tone="danger" title="تعذّر تحميل صفحة الاشتراك">
          <p>{page.message}</p>
          {page.code === 'DEVICE_NOT_REGISTERED' || page.code === 'DEVICE_REVOKED' ? (
            <p className="mt-2">
              <Link to="/account/devices" className="font-semibold text-link underline">
                إدارة الأجهزة المسجّلة
              </Link>
            </p>
          ) : null}
        </Alert>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <SubscriptionPanel
            userId={session.authenticated ? session.userId : ''}
            plan={page.data.plan}
            payment={page.data.payment}
            hasActiveSubscription={Boolean(page.data.subscription?.isActive)}
            orders={page.data.orders}
          />
          <div className="space-y-5">
            <RedeemCode />
            <div className="rounded-[12px] bg-surface-soft p-4 text-[15px] leading-8 text-muted">
              <p className="font-semibold text-text">ملاحظات مهمة</p>
              <ul className="mt-1 list-inside list-disc">
                <li>صلاحية الاشتراك تنتهي في 30 جوان من الموسم الحالي.</li>
                <li>الاشتراك شخصي، والحساب يبقى محفوظاً بين المواسم.</li>
                <li>تقدم الموسم الجديد ومذاكرة البطاقات يبدآن من جديد.</li>
                <li>الدفع عند الاستلام: لا يُفعّل الكود قبل تأكيد التسليم من الإدارة.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
