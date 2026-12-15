import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert } from '#/components/ui/primitives'
import { TodaySections } from '#/features/dashboard/components/TodaySections'
import { getTodayFn } from '#/features/learning/server/units.fns'

export const Route = createFileRoute('/_app/today')({
  loader: () => getTodayFn(),
  component: Today,
})
function Today() {
  const result = Route.useLoaderData()
  if (!result.ok)
    return (
      <Alert tone="warning" title="تعذّر تحميل بيانات اليوم">
        {result.message}{' '}
        <Link to="/units" className="underline">
          الوحدات
        </Link>{' '}
        ·{' '}
        <Link to="/review" className="underline">
          المراجعة
        </Link>{' '}
        ·{' '}
        <Link to="/account" className="underline">
          حسابي
        </Link>
      </Alert>
    )
  return <TodaySections data={result.data} />
}
