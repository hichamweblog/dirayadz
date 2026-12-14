import { createFileRoute, Link, Outlet, useRouter } from '@tanstack/react-router'
import { BrandMark } from '#/components/layout/Brand'
import { Alert, Badge } from '#/components/ui/primitives'
import { MfaGate } from '#/features/admin/components/MfaGate'
import { getAdminGateFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin')({
  loader: () => getAdminGateFn(),
  component: AdminLayout,
})

const ADMIN_NAV = [
  { to: '/admin', label: 'لوحة التحكم' },
  { to: '/admin/units', label: 'المحتوى' },
  { to: '/admin/orders', label: 'الطلبات والأكواد' },
  { to: '/admin/vouchers', label: 'الأكواد' },
  { to: '/admin/reports', label: 'البلاغات' },
  { to: '/admin/audit', label: 'التدقيق والتحليلات' },
  { to: '/admin/students', label: 'الطلاب' },
  { to: '/admin/settings', label: 'الإعدادات' },
] as const

function AdminLayout() {
  const gate = Route.useLoaderData()
  const router = useRouter()

  if (!gate.allowed) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <div className="mb-4 flex items-center gap-3">
          <BrandMark />
          <h1 className="text-[24px]">لوحة الإدارة</h1>
        </div>
        <Alert tone="danger" title="الوصول غير مسموح">
          {gate.reason === 'AUTH_REQUIRED'
            ? 'سجّل الدخول بحساب المالك ثم أعد المحاولة.'
            : gate.reason === 'DATABASE_UNAVAILABLE'
              ? 'تعذّر التحقق من الصلاحيات بسبب مشكلة اتصال.'
              : 'هذا الحساب لا يملك دوراً إدارياً.'}
        </Alert>
        <Link to="/" className="mt-4 inline-block font-semibold text-link underline">
          العودة إلى المنصة
        </Link>
      </main>
    )
  }

  if (!gate.aal2) {
    return (
      <main className="px-4 py-10">
        <MfaGate
          onVerified={() => {
            void router.invalidate()
          }}
        />
      </main>
    )
  }

  return (
    <div className="min-h-dvh bg-surface-soft/40">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark size={36} />
            <div>
              <p className="font-heading text-[20px] font-extrabold">إدارة دِراية</p>
              <p className="text-[15px] text-muted">{gate.email}</p>
            </div>
            <Badge tone="success">{gate.role}</Badge>
          </div>
          <Link to="/today" className="text-[15px] font-semibold text-link underline">
            واجهة الطالب
          </Link>
        </div>
        <nav aria-label="تنقل الإدارة" className="mx-auto max-w-[1100px] overflow-x-auto px-4">
          <ul className="flex gap-1">
            {ADMIN_NAV.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex min-h-12 items-center whitespace-nowrap rounded-t-[8px] px-3 text-[15px] font-semibold text-muted"
                  activeProps={{
                    className: 'bg-surface-soft text-primary',
                    'aria-current': 'page',
                  }}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto max-w-[1100px] px-4 py-5">
        <Outlet />
      </main>
    </div>
  )
}
