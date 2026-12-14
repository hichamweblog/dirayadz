import { createFileRoute } from '@tanstack/react-router'
import { getPublicEnv } from '#/lib/env'

export const Route = createFileRoute('/health')({
  loader: () => {
    try {
      getPublicEnv()
      return { status: 'ok' as const, service: 'diraya' }
    } catch {
      return { status: 'degraded' as const, service: 'diraya' }
    }
  },
  component: HealthPage,
})

function HealthPage() {
  const health = Route.useLoaderData()
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-[26px] font-bold">حالة المنصة</h1>
      <p className="mt-3 text-[17px] text-muted">
        {health.status === 'ok'
          ? 'الخدمة تعمل بشكل طبيعي.'
          : 'الخدمة تحتاج إلى مراجعة إعدادات التشغيل.'}
      </p>
    </main>
  )
}
