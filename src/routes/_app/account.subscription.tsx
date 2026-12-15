import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert } from '#/components/ui/primitives'
import { SubscriptionPanel } from '#/features/billing/components/SubscriptionPanel'
import { getSubscriptionPageFn } from '#/features/billing/server/billing.fns'

export const Route = createFileRoute('/_app/account/subscription')({
  loader: () => getSubscriptionPageFn(),
  component: SubscriptionPage,
})
function SubscriptionPage() {
  const result = Route.useLoaderData()
  return (
    <div className="mx-auto max-w-[1040px] space-y-5">
      <Link
        to="/account"
        className="inline-flex min-h-12 items-center text-base text-link underline"
      >
        حسابي
      </Link>
      <h1 className="text-chapter">الاشتراك والدفع</h1>
      {result.ok ? (
        <SubscriptionPanel data={result.data} />
      ) : (
        <Alert tone="danger" title="تعذّر تحميل صفحة الاشتراك">
          {result.message}
          {['DEVICE_REVOKED', 'DEVICE_NOT_REGISTERED'].includes(result.code) && (
            <Link to="/account/devices" className="block text-link underline">
              إدارة الأجهزة المسجّلة
            </Link>
          )}
        </Alert>
      )}
    </div>
  )
}
