import { createFileRoute, Link, Outlet, useRouter } from '@tanstack/react-router'
import { Alert } from '#/components/ui/primitives'
import { AdminWorkspace } from '#/features/admin/components/AdminWorkspace'
import { MfaGate } from '#/features/admin/components/MfaGate'
import { getAdminGateFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin')({
  head: () => ({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] }),
  loader: () => getAdminGateFn(),
  component: AdminLayout,
})
function AdminLayout() {
  const gate = Route.useLoaderData()
  const router = useRouter()
  if (!gate.allowed)
    return (
      <main className="mx-auto max-w-lg space-y-5 px-4 py-16">
        <h1 className="text-chapter">إدارة دِراية</h1>
        <Alert tone="danger" title="الوصول غير مسموح">
          {gate.reason === 'AUTH_REQUIRED'
            ? 'سجّل الدخول بحساب الإدارة.'
            : gate.reason === 'DATABASE_UNAVAILABLE'
              ? 'تعذّر التحقق من الصلاحيات. تحقّق من الاتصال.'
              : 'هذا الحساب لا يملك دورًا إداريًا.'}
        </Alert>
        <Link className="inline-flex min-h-12 items-center text-link underline" to="/">
          العودة إلى المنصة
        </Link>
      </main>
    )
  if (!gate.aal2)
    return (
      <main className="px-4 py-10">
        <MfaGate onVerified={() => void router.invalidate()} />
      </main>
    )
  return (
    <AdminWorkspace role={gate.role} email={gate.email}>
      <Outlet />
    </AdminWorkspace>
  )
}
