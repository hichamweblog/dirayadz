import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import { AppHeader, BottomNav } from '#/components/layout/AppNav'
import { Alert } from '#/components/ui/primitives'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/_app')({
  loader: async ({ location }) => {
    const session = await getAuthSessionFn()
    if (!session.authenticated)
      throw redirect({
        to: '/',
        search: location.pathname === '/account/subscription' ? { checkout: true } : {},
      })
    return session
  },
  component: AppLayout,
})

function AppLayout() {
  const session = Route.useLoaderData()

  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main-content" className="skip-link">
        تجاوز إلى المحتوى الرئيسي
      </a>
      <AppHeader
        name={session.name}
        isSubscribed={Boolean(session.subscriptionEndsAt)}
        endsOnLabel={
          session.subscriptionEndsAt ? formatArabicDate(session.subscriptionEndsAt) : null
        }
        isAdmin={Boolean(session.role)}
      />
      {!session.deviceRegistered ? (
        <div className="mx-auto max-w-[1248px] px-4 pt-4">
          <Alert tone="warning" title="هذا الجهاز غير مسجّل">
            لتأمين حسابك، سجّل هذا الجهاز أو أزل جهازاً قديماً من{' '}
            <Link to="/account/devices" className="font-semibold text-link underline">
              صفحة الأجهزة
            </Link>
            .
          </Alert>
        </div>
      ) : null}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1248px] px-4 pb-28 pt-5 md:pb-12"
      >
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
