import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge } from '#/components/ui/primitives'
import { getUnitsOverviewFn } from '#/features/learning/server/units.fns'
import { UnitsGrid } from '#/features/units/components/UnitsGrid'

export const Route = createFileRoute('/_app/units/')({
  loader: async () => await getUnitsOverviewFn(),
  component: UnitsPage,
})

function UnitsPage() {
  const response = Route.useLoaderData()
  if (!response.ok)
    return (
      <Alert tone="warning" title="تعذّر تحميل المحتوى">
        {response.message}
      </Alert>
    )
  const data = response.data

  if ('entries' in data)
    return (
      <div className="space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-[28px]">الوحدات</h1>
            <p className="mt-1 text-[17px] text-muted">
              البرنامج كامل في 18 وحدة تغطي 19 وحدة وزارية. الوحدة الوزارية 13 مدمجة في الوحدة 12.
            </p>
          </div>
          <Badge tone={data.isOwner || data.hasActiveSubscription ? 'success' : 'info'}>
            {data.isOwner
              ? 'وصول المالك — جميع الوحدات'
              : data.hasActiveSubscription
                ? 'اشتراك موسم نشط'
                : 'الوحدتان 01 و02 مجانيتان'}
          </Badge>
        </header>

        {!data.hasActiveSubscription && !data.isOwner ? (
          <Link
            to="/account/subscription"
            className="inline-flex h-12 items-center rounded-control border-2 border-text bg-primary px-4 text-[16px] font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
          >
            فتح بقية الوحدات بالاشتراك
          </Link>
        ) : null}
        <UnitsGrid units={data.units} />
      </div>
    )
}
