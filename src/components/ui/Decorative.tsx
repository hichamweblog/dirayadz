export function DotGrid({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 120 96" fill="currentColor">
      {[12, 36, 60, 84].map((y) =>
        [12, 36, 60, 84, 108].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" />),
      )}
    </svg>
  )
}

export function CornerFrame({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="square"
    >
      <path d="M10 38V10h28M82 10h28v28M110 82v28H82M38 110H10V82" />
    </svg>
  )
}

export function StepBars({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 140 100">
      <rect
        x="10"
        y="64"
        width="22"
        height="26"
        rx="4"
        fill="#FFFFFF"
        stroke="#122D52"
        strokeWidth="4"
      />
      <rect
        x="42"
        y="48"
        width="22"
        height="42"
        rx="4"
        fill="#39D5DC"
        stroke="#122D52"
        strokeWidth="4"
      />
      <rect
        x="74"
        y="30"
        width="22"
        height="60"
        rx="4"
        fill="#2F55E0"
        stroke="#122D52"
        strokeWidth="4"
      />
      <rect
        x="106"
        y="12"
        width="22"
        height="78"
        rx="4"
        fill="#FFD34D"
        stroke="#122D52"
        strokeWidth="4"
      />
    </svg>
  )
}
