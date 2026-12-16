import { Link, useLocation } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { BrandMark } from '#/components/layout/Brand'
import { Button } from '#/components/ui/primitives'
import { Sheet } from '#/components/ui/Sheet'
import type { AdminContext } from '../server/guard'

const groups = [
  {
    label: 'المتابعة',
    links: [
      ['/admin', 'نظرة عامة'],
      ['/admin/students', 'الطلاب'],
      ['/admin/subscriptions', 'الاشتراكات'],
    ],
  },
  {
    label: 'التعليم',
    links: [
      ['/admin/units', 'المنهج والوحدات'],
      ['/admin/coverage', 'تغطية المحتوى'],
      ['/admin/questions', 'بنك الأسئلة'],
      ['/admin/reports', 'البلاغات'],
    ],
  },
  {
    label: 'العمليات',
    links: [
      ['/admin/orders', 'المدفوعات والتوصيل'],
      ['/admin/vouchers', 'أكواد التفعيل'],
    ],
  },
  {
    label: 'المنصة',
    links: [
      ['/admin/audit', 'التدقيق والتحليلات'],
      ['/admin/settings', 'الإعدادات'],
    ],
  },
] as const

export function AdminWorkspace({
  role,
  email,
  children,
}: {
  role: AdminContext['role']
  email: string | null
  children: ReactNode
}) {
  const [show, setShow] = useState(false)
  const path = useLocation({ select: (l) => l.pathname })
  const manager = role === 'order_manager'
  const nav = (
    <nav aria-label="تنقل الإدارة" className="space-y-5 text-base">
      {groups.map((group) => {
        const links = group.links.filter(([to]) => !manager || to === '/admin/orders')
        return (
          links.length > 0 && (
            <section key={group.label}>
              <h2 className="mb-1 px-3 text-base text-muted">{group.label}</h2>
              {links.map(([to, title]) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setShow(false)}
                  activeOptions={{ exact: to === '/admin', includeSearch: false }}
                  className="flex min-h-12 items-center border-s-4 px-3 font-semibold transition"
                  activeProps={{
                    className: 'border-text bg-accent-yellow text-text',
                    'aria-current': 'page',
                  }}
                  inactiveProps={{
                    className: 'border-transparent text-text hover:bg-surface-soft hover:text-link',
                  }}
                >
                  {title}
                </Link>
              ))}
            </section>
          )
        )
      })}
    </nav>
  )
  return (
    <div className="admin-workspace min-h-dvh bg-surface-tint text-base">
      <a href="#main-content" className="skip-link">
        تجاوز إلى المحتوى الرئيسي
      </a>
      <header className="border-b-2 border-border bg-surface">
        <div className="mx-auto flex max-w-app flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark size={36} />
            <span className="font-heading text-xl font-extrabold">إدارة دِراية</span>
          </div>
          <Button
            className="lg:hidden"
            tone="secondary"
            aria-haspopup="dialog"
            onClick={() => setShow(true)}
          >
            القائمة
          </Button>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <bdi className="hidden max-w-60 truncate md:block">{email}</bdi>
            <span className="text-secondary">
              {manager ? 'مسيّر الطلبات' : role === 'owner' ? 'المالك' : 'مشرف'}
            </span>
            <Link to="/today" className="inline-flex min-h-12 items-center text-link underline">
              واجهة الطالب
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-app gap-6 px-4 py-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-auto">
          {nav}
        </aside>
        {show && (
          <Sheet title="إدارة دِراية" onDismiss={() => setShow(false)}>
            {nav}
          </Sheet>
        )}
        <main id="main-content" tabIndex={-1} className="min-w-0">
          {manager && path !== '/admin/orders' ? (
            <Link
              to="/admin/orders"
              className="inline-flex min-h-12 items-center text-link underline"
            >
              فتح الطلبات والمدفوعات ←
            </Link>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  )
}
