export function GeoStar({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
    >
      <path d="M50 4 62 26 86 14 74 38 96 50 74 62 86 86 62 74 50 96 38 74 14 86 26 62 4 50 26 38 14 14 38 26Z" />
      <circle cx="50" cy="50" r="12" />
    </svg>
  )
}

export function Spark({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 100 100"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinejoin="round"
    >
      <path d="M50 6c4 22 18 36 44 44-26 8-40 22-44 44-4-22-18-36-44-44 26-8 40-22 44-44Z" />
    </svg>
  )
}

export function ArchLines({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 200 120"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
    >
      <path d="M8 112a92 92 0 0 1 184 0" />
      <path d="M28 112a72 72 0 0 1 144 0" />
      <path d="M48 112a52 52 0 0 1 104 0" />
      <path d="M68 112a32 32 0 0 1 64 0" />
    </svg>
  )
}
