import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge, SectionTitle } from '#/components/ui/primitives'
import { getUnitsOverviewFn } from '#/features/learning/server/units.fns'
import { UnitsGrid } from '#/features/units/components/UnitsGrid'

export const Route = createFileRoute('/_app/units/')({
  loader: () => getUnitsOverviewFn(),
  component: UnitsPage,
})

function UnitsPage() {
  const result = Route.useLoaderData()

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px]">الوحدات</h1>
          <p className="mt-1 text-[17px] text-muted">
            البرنامج كامل في 18 وحدة تغطي 19 وحدة وزارية. الوحدة الوزارية 13 مدمجة في الوحدة 12.
          </p>
        </div>
        {result.ok ? (
          <Badge
            tone={result.data.isOwner || result.data.hasActiveSubscription ? 'success' : 'info'}
          >
            {result.data.isOwner
              ? 'وصول المالك — جميع الوحدات'
              : result.data.hasActiveSubscription
                ? 'اشتراك موسم نشط'
                : 'الوحدتان 01 و02 مجانيتان'}
          </Badge>
        ) : null}
      </header>

      {!result.ok ? (
        <Alert tone="warning" title="تعذّر تحميل الوحدات">
          {result.message}
        </Alert>
      ) : (
        <>
          <div className="rounded-[12px] border border-border bg-surface-soft p-4">
            <SectionTitle
              title="تنقّل حر"
              hint="لا يوجد تسلسل إجباري: افتح أي وحدة متاحة وأي تبويب منها. يُحفظ آخر موضع تلقائياً."
            />
            {!result.data.hasActiveSubscription && !result.data.isOwner ? (
              <Link
                to="/account/subscription"
                className="inline-flex h-12 items-center rounded-[8px] bg-primary px-4 text-[16px] font-semibold text-on-primary"
              >
                فتح بقية الوحدات بالاشتراك
              </Link>
            ) : null}
          </div>
          <UnitsGrid units={result.data.units} />
        </>
      )}
    </div>
  )
}
