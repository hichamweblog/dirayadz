import { Link } from '@tanstack/react-router'

export function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <img
      src="/brand-mark.svg"
      width={size}
      height={size}
      alt="شعار دِراية"
      className="shrink-0 object-contain"
    />
  )
}

export function Brand({ subtitle }: { subtitle?: string }) {
  return (
    <Link
      to="/"
      className="flex min-h-12 min-w-12 items-center gap-3"
      aria-label="دِراية — الصفحة الرئيسية"
    >
      <img
        src="/brand-logo.svg"
        alt=""
        width={108}
        height={40}
        className="h-10 w-auto shrink-0 sm:h-11"
      />
      {subtitle ? (
        <span className="hidden border-s-2 border-border ps-3 text-base text-muted lg:block">
          {subtitle}
        </span>
      ) : null}
    </Link>
  )
}
