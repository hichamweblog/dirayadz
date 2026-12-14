import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { ChevronIcon } from '#/components/layout/icons'
import { Alert, Badge, Card, SectionTitle } from '#/components/ui/primitives'
import { signOutLocalFn } from '#/features/auth/server/auth.fns'
import { ORDER_STATUS_LABELS } from '#/features/billing/logic/order'
import { getAccountOverviewFn } from '#/features/billing/server/billing.fns'
import { formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'

export const Route = createFileRoute('/_app/account/')({
  loader: () => getAccountOverviewFn(),
  component: AccountPage,
})

const LINKS = [
  {
    to: '/account/subscription',
    title: 'الاشتراك والدفع',
    description: 'تفعيل الموسم، رفع الوصل، أو إدخال كود.',
  },
  {
    to: '/account/devices',
    title: 'الأجهزة',
    description: 'حتى أربعة أجهزة مسجّلة، وإدارة الجلسات.',
  },
] as const

function AccountPage() {
  const result = Route.useLoaderData()
  const router = useRouter()

  async function signOut() {
    await signOutLocalFn({ data: undefined })
    await router.navigate({ to: '/' })
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[28px]">حسابي</h1>
        <p className="mt-1 text-[17px] text-muted">الاشتراك، الطلبات، الأجهزة، والدعم.</p>
      </header>

      {!result.ok ? (
        <Alert tone="warning" title="تعذّر تحميل الحساب">
          {result.message}
        </Alert>
      ) : (
        <>
          <Card>
            <SectionTitle title="الملف" hint={result.data.profile?.email ?? ''} />
            <p className="text-[19px] font-semibold">
              {result.data.profile?.full_name ?? 'طالب دِراية'}
            </p>
            <p className="mt-1 text-[16px] text-muted">{result.data.season.nameAr}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {result.data.subscription?.isActive ? (
                <Badge tone="success">
                  اشتراك نشط حتى {formatArabicDate(result.data.subscription.endsAt)}
                </Badge>
              ) : (
                <Badge tone="warning">لا يوجد اشتراك نشط</Badge>
              )}
              <Badge>{result.data.deviceCount} / 4 أجهزة</Badge>
              {result.data.reportCount > 0 ? <Badge>{result.data.reportCount} بلاغ</Badge> : null}
            </div>
          </Card>

          <ul className="grid gap-3 sm:grid-cols-2">
            {LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="flex min-h-[80px] items-center justify-between gap-3 rounded-[12px] border border-border p-4"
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

          <Card>
            <SectionTitle title="آخر الطلبات" />
            {result.data.orders.length === 0 ? (
              <p className="text-[16px] text-muted">لا توجد طلبات بعد.</p>
            ) : (
              <ul className="divide-y divide-border">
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
                  className="inline-flex h-12 items-center rounded-[8px] border-2 border-control-border px-4 font-semibold text-link"
                >
                  واتساب
                </a>
              ) : null}
              {SUPPORT_LINKS.telegram ? (
                <a
                  href={SUPPORT_LINKS.telegram}
                  className="inline-flex h-12 items-center rounded-[8px] border-2 border-control-border px-4 font-semibold text-link"
                >
                  تلغرام
                </a>
              ) : null}
              {SUPPORT_LINKS.email ? (
                <a
                  href={`mailto:${SUPPORT_LINKS.email}`}
                  className="inline-flex h-12 items-center rounded-[8px] border-2 border-control-border px-4 font-semibold text-link"
                >
                  البريد الإلكتروني
                </a>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex h-12 items-center rounded-[8px] bg-danger px-4 font-semibold text-white"
            >
              تسجيل الخروج من هذا الجهاز
            </button>
          </Card>
        </>
      )}
    </div>
  )
}
