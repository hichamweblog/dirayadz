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
    <Link to="/" className="flex items-center gap-3" aria-label="دِراية — الصفحة الرئيسية">
      <img src="/brand-logo.svg" alt="" className="h-10 w-auto shrink-0 sm:h-11" />
      {subtitle ? <span className="hidden text-[14px] text-muted sm:block">{subtitle}</span> : null}
    </Link>
  )
}
