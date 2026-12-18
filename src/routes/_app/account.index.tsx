import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { ChevronIcon } from '#/components/layout/icons'
import { Alert, Badge, Card, SectionTitle } from '#/components/ui/primitives'
import { ProfileNameEditor } from '#/features/auth/components/ProfileNameEditor'
import { signOutLocalFn } from '#/features/auth/server/auth.fns'
import { ORDER_STATUS_LABELS } from '#/features/billing/logic/order'
import { getAccountOverviewFn } from '#/features/billing/server/billing.fns'
import { ReviewSettingsCard } from '#/features/learning/components/ReviewSettingsCard'
import { getMyReviewSettingsFn } from '#/features/learning/server/review.fns'
import { formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'

export const Route = createFileRoute('/_app/account/')({
  loader: async () => {
    const [overview, reviewSettings] = await Promise.all([
      getAccountOverviewFn(),
      getMyReviewSettingsFn(),
    ])
    return { overview, reviewSettings }
  },
  component: AccountPage,
})

const LINKS = [
  {
    to: '/account/subscription',
    title: 'الاشتراك والدفع',
    description: 'تفعيل الاشتراك، رفع الوصل، أو إدخال كود.',
  },
  {
    to: '/account/devices',
    title: 'الأجهزة',
    description: 'حتى أربعة أجهزة مسجّلة، وإدارة الجلسات.',
  },
] as const

function AccountPage() {
  const { overview: result, reviewSettings } = Route.useLoaderData()
  const router = useRouter()
  const hasActiveSubscription = result.ok && (result.data.subscription?.isActive ?? false)
  const hasPendingOrder =
    result.ok &&
    result.data.orders.some((order) =>
      ['awaiting_payment', 'pending_review', 'approved'].includes(order.status),
    )
  const accountLinks = [
    {
      ...LINKS[0],
      title: hasActiveSubscription
        ? 'الاشتراك والدفع'
        : hasPendingOrder
          ? 'تابع طلب اشتراكك'
          : 'اشترك الآن',
      description: hasActiveSubscription
        ? LINKS[0].description
        : hasPendingOrder
          ? 'تابع حالة الدفع أو أكمل تفعيل اشتراكك.'
          : 'اختر طريقة الدفع وفعّل وصولك إلى الوحدات المدفوعة.',
    },
    LINKS[1],
  ]

  async function signOut() {
    await signOutLocalFn({ data: undefined })
    await router.navigate({ to: '/' })
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[28px]">حسابي</h1>
        <p className="mt-1 text-[17px] text-muted">
          الاشتراك، الطلبات، الأجهزة، وإعدادات المراجعة.
        </p>
      </header>

      {!result.ok ? (
        <Alert tone="warning" title="تعذّر تحميل الحساب">
          {result.message}
        </Alert>
      ) : (
        <>
          <Card>
            <SectionTitle
              title="الملف"
              hint={<bdi className="break-all">{result.data.profile?.email}</bdi>}
            />
            <ProfileNameEditor initialName={result.data.profile?.full_name ?? null} />
            <p className="mt-1 text-[16px] text-muted">
              {result.data.season
                ? 'السنة الدراسية الحالية'
                : 'لا يوجد تسجيل متاح حالياً. يمكنك مراجعة طلباتك السابقة.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {result.data.subscription?.isActive ? (
                <Badge tone="success">اشتراك نشط حتى نهاية السنة الدراسية</Badge>
              ) : (
                <Badge tone="warning">لا يوجد اشتراك نشط</Badge>
              )}
              <Badge>{result.data.deviceCount} / 4 أجهزة</Badge>
              {result.data.reportCount > 0 ? <Badge>{result.data.reportCount} بلاغ</Badge> : null}
            </div>
          </Card>

          <ul className="grid gap-3 sm:grid-cols-2">
            {accountLinks.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className={`flex min-h-[80px] items-center justify-between gap-3 rounded-card border-2 p-4 transition ${
                    link.to === '/account/subscription' && !hasActiveSubscription
                      ? 'border-text bg-accent-yellow shadow-hard-sm hover:shadow-hard'
                      : 'border-border bg-surface hover:border-text hover:shadow-hard-sm'
                  }`}
                >
                  <span>
                    <span className="block text-[19px] font-semibold">{link.title}</span>
                    <span className="mt-1 block text-[15px] text-muted">{link.description}</span>
                  </span>
                  <ChevronIcon className="h-5 w-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>

          {reviewSettings.ok ? (
            <ReviewSettingsCard
              initialDailyNew={reviewSettings.data.dailyNew}
              initialDailyMax={reviewSettings.data.dailyMax}
            />
          ) : null}

          <Card>
            <SectionTitle title="آخر الطلبات" />
            {result.data.orders.length === 0 ? (
              <p className="text-[16px] text-muted">لا توجد طلبات بعد.</p>
            ) : (
              <ul className="divide-y divide-border-soft">
                {result.data.orders.slice(0, 5).map((order) => (
                  <li
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <p className="text-[16px] font-semibold" dir="ltr">
                        <bdi>{order.reference}</bdi>
                      </p>
                      <p className="text-[15px] text-muted">
                        {formatArabicDate(order.created_at)} —{' '}
                        {order.amount_dzd + order.delivery_fee_dzd} دج
                      </p>
                    </div>
                    <Badge
                      tone={
                        order.status === 'approved'
                          ? 'success'
                          : order.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {ORDER_STATUS_LABELS[order.status] ?? order.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <SectionTitle title="الدعم" hint="لأي مشكلة في الدفع أو التفعيل." />
            <div className="flex flex-wrap gap-2">
              {SUPPORT_LINKS.whatsapp ? (
                <a
                  href={SUPPORT_LINKS.whatsapp}
                  className="inline-flex h-12 items-center rounded-control border-2 border-text bg-surface px-4 font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
                >
                  واتساب
                </a>
              ) : null}
              {SUPPORT_LINKS.telegram ? (
                <a
                  href={SUPPORT_LINKS.telegram}
                  className="inline-flex h-12 items-center rounded-control border-2 border-text bg-surface px-4 font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
                >
                  تلغرام
                </a>
              ) : null}
              {SUPPORT_LINKS.email ? (
                <a
                  href={`mailto:${SUPPORT_LINKS.email}`}
                  className="inline-flex h-12 items-center rounded-control border-2 border-text bg-surface px-4 font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
                >
                  البريد الإلكتروني
                </a>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex h-12 items-center rounded-control border-2 border-text bg-danger px-4 font-semibold text-on-primary shadow-hard-sm transition hover:brightness-95"
            >
              تسجيل الخروج من هذا الجهاز
            </button>
          </Card>
        </>
      )}
    </div>
  )
}
