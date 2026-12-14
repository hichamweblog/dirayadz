import { Link } from '@tanstack/react-router'
import { Brand } from './Brand'
import { BookIcon, CardsIcon, SunIcon, UserIcon } from './icons'

const NAV_ITEMS = [
  { to: '/today', label: 'اليوم', Icon: SunIcon },
  { to: '/units', label: 'الوحدات', Icon: BookIcon },
  { to: '/review', label: 'المراجعة', Icon: CardsIcon },
  { to: '/account', label: 'حسابي', Icon: UserIcon },
] as const

export function BottomNav() {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-[1248px] items-stretch">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <Link
              to={to}
              className="flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[15px] font-semibold text-muted"
              activeProps={{ className: 'text-primary', 'aria-current': 'page' }}
            >
              <Icon className="h-6 w-6" />
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function AppHeader({
  name,
  isSubscribed,
  endsOnLabel,
  isAdmin,
}: {
  name: string | null
  isSubscribed: boolean
  endsOnLabel: string | null
  isAdmin: boolean
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1248px] items-center justify-between gap-3 px-4 py-3">
        <Brand subtitle="العلوم الإسلامية — بكالوريا" />
        <div className="flex items-center gap-2">
          {isSubscribed ? (
            <span className="hidden rounded-full bg-success-soft px-3 py-1 text-[15px] font-semibold text-success sm:inline">
              اشتراك نشط{endsOnLabel ? ` حتى ${endsOnLabel}` : ''}
            </span>
          ) : null}
          {isAdmin ? (
            <Link
              to="/admin"
              className="hidden min-h-12 items-center rounded-[8px] border-2 border-control-border px-3 text-[15px] font-semibold text-link sm:inline-flex"
            >
              الإدارة
            </Link>
          ) : null}
          <span className="max-w-[130px] truncate text-[15px] text-muted" title={name ?? undefined}>
            {name ?? 'حسابي'}
          </span>
        </div>
      </div>
      <nav aria-label="تنقل سطح المكتب" className="hidden border-t border-border md:block">
        <ul className="mx-auto flex max-w-[1248px] gap-1 px-4">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="flex min-h-12 items-center gap-2 px-4 text-[17px] font-semibold text-muted"
                activeProps={{
                  className: 'text-primary border-b-2 border-primary',
                  'aria-current': 'page',
                }}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
