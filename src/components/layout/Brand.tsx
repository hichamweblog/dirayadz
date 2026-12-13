import { Link } from '@tanstack/react-router'

export function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="شعار دِراية"
      className="shrink-0"
    >
      <rect width="48" height="48" rx="12" fill="#315787" />
      <path
        d="M14 33V17.5c0-1.4 1.1-2.5 2.5-2.5H34v18H16.5c-1.4 0-2.5-1.1-2.5-2.5Z"
        fill="#EEF3FF"
      />
      <path
        d="M16.5 15H34M19.5 22h10M19.5 26.5h7"
        stroke="#315787"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="34" cy="33" r="3.4" fill="#FFD34D" />
    </svg>
  )
}

export function Brand({ subtitle }: { subtitle?: string }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="دِراية — الصفحة الرئيسية">
      <BrandMark />
      <span className="leading-tight">
        <span className="block font-heading text-[24px] font-extrabold text-text">دِراية</span>
        {subtitle ? <span className="block text-[15px] text-muted">{subtitle}</span> : null}
      </span>
    </Link>
  )
}
