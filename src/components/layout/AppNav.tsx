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
      className="app-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t-2 border-text bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-[1248px] items-stretch">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <Link
              to={to}
              className="flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[15px] font-semibold transition"
              activeProps={{
                className: 'bg-primary text-on-primary hover:bg-primary-hover',
                'aria-current': 'page',
              }}
              inactiveProps={{
                className: 'text-muted hover:bg-surface-soft hover:text-link',
              }}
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
    <header className="app-header sticky top-0 z-30 border-b-2 border-text bg-surface">
      <div className="mx-auto flex max-w-[1248px] items-center justify-between gap-3 px-4 py-3">
        <Brand />
        <div className="flex items-center gap-2">
          {isSubscribed ? (
            <span className="hidden rounded-full border-2 border-success bg-success-soft px-3 py-1 text-[15px] font-semibold text-success sm:inline">
              ✓ اشتراك نشط{endsOnLabel ? ` حتى ${endsOnLabel}` : ''}
            </span>
          ) : null}
          {isAdmin ? (
            <Link
              to="/admin"
              className="hidden min-h-12 items-center rounded-control border-2 border-text bg-surface px-3 text-[15px] font-semibold text-text shadow-hard-sm sm:inline-flex"
            >
              الإدارة
            </Link>
          ) : null}
          <Link
            to="/account"
            className="inline-flex min-h-12 max-w-[130px] items-center text-base text-link"
            title={name ?? undefined}
          >
            <bdi className="truncate">{name ?? 'حسابي'}</bdi>
          </Link>
        </div>
      </div>
      <nav aria-label="تنقل سطح المكتب" className="hidden border-t-2 border-text md:block">
        <ul className="mx-auto flex max-w-[1248px] gap-1 px-4 py-1.5">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="flex min-h-12 items-center gap-2 rounded-control px-4 text-[17px] font-semibold transition"
                activeProps={{
                  className: 'bg-primary text-on-primary shadow-hard-sm hover:bg-primary-hover',
                  'aria-current': 'page',
                }}
                inactiveProps={{
                  className: 'text-muted hover:bg-surface-soft hover:text-link',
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
