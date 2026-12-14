import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Button, Card } from '#/components/ui/primitives'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import {
  ContinueCard,
  ReviewPrompt,
  TodayGreeting,
  TodayMetrics,
} from '#/features/dashboard/components/TodaySections'
import { getTodayFn } from '#/features/learning/server/units.fns'

export const Route = createFileRoute('/_app/today')({
  loader: async () => {
    const [session, today] = await Promise.all([getAuthSessionFn(), getTodayFn()])
    return { session, today }
  },
  component: TodayPage,
})

function TodayPage() {
  const { session, today } = Route.useLoaderData()

  if (!today.ok) {
    return (
      <div className="space-y-4">
        <TodayGreeting name={session.name ?? null} seasonName={session.season?.nameAr ?? 'دِراية'} />
        <Alert tone="warning" title="تعذّر تحميل بيانات اليوم">
          {today.message} تحقق من اتصالك وأعد تحميل الصفحة.
        </Alert>
        <Card>
          <p className="text-[17px] font-semibold">حتى مع انقطاع التحميل، يمكنك:</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link
              to="/units"
              className="inline-flex h-12 items-center rounded-[8px] border-2 border-control-border px-4 font-semibold text-link"
            >
              استعراض الوحدات
            </Link>
            <Link
              to="/review"
              className="inline-flex h-12 items-center rounded-[8px] border-2 border-control-border px-4 font-semibold text-link"
            >
              المراجعة
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  const data = today.data

  return (
    <div className="space-y-6">
      <TodayGreeting name={session.name ?? null} seasonName={data.season.nameAr ?? 'دِراية'} />

      {!data.subscription?.isActive && !data.isOwner ? (
        <Alert tone="info" title="وصلت إلى الوحدتين المجانيتين">
          الوحدتان 01 و02 متاحتان بالكامل. لفتح بقية الوحدات وأدواتها، فعّل اشتراك موسم البكالوريا من
          صفحة{' '}
          <Link to="/account/subscription" className="font-semibold text-link underline">
            الاشتراك
          </Link>
          .
        </Alert>
      ) : null}

      <ContinueCard continueLearning={data.continueLearning} suggested={data.suggestedUnit} />
      <ReviewPrompt dueCards={data.metrics.dueCards} newBudget={data.metrics.newCardsBudget} />
      <TodayMetrics metrics={data.metrics} />

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[20px]">فهرس الوحدات</h2>
          <p className="mt-1 text-[16px] text-muted">
            {data.accessibleUnitCount} وحدة متاحة لك من أصل {data.totalUnitCount}. التنقل حر بين كل
            الوحدات والتبويبات المتاحة.
          </p>
        </div>
        <Link
          to="/units"
          className="inline-flex h-[52px] items-center justify-center rounded-[8px] border-2 border-control-border px-5 font-semibold text-link"
        >
          عرض الوحدات
        </Link>
      </Card>

      <div className="flex justify-center">
        <Button
          tone="ghost"
          onClick={() => {
            window.location.reload()
          }}
        >
          تحديث البيانات
        </Button>
      </div>
    </div>
  )
}
