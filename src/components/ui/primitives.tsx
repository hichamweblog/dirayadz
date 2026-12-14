import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'

type ButtonTone = 'primary' | 'secondary' | 'ghost' | 'danger'

const toneClasses: Record<ButtonTone, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-press',
  secondary: 'bg-surface-soft text-text border-2 border-control-border hover:bg-[#e7edf9]',
  ghost: 'bg-transparent text-link hover:bg-surface-soft',
  danger: 'bg-danger text-white hover:bg-[#9d2632]',
}

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[8px] px-5 text-[17px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60'

export function Button({
  children,
  tone = 'primary',
  className = '',
  size = 'md',
  type = 'button',
  ...rest
}: {
  children: ReactNode
  tone?: ButtonTone
  className?: string
  size?: 'md' | 'lg' | 'sm'
  type?: 'button' | 'submit'
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className' | 'children'>) {
  const height = size === 'lg' ? 'h-[52px]' : size === 'sm' ? 'min-h-12 text-[15px] px-3' : ''
  return (
    <button type={type} className={`${base} ${height} ${toneClasses[tone]} ${className}`} {...rest}>
      {children}
    </button>
  )
}

export function Card({
  children,
  className = '',
  as: Tag = 'section',
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'article' | 'div' | 'li'
}) {
  return (
    <Tag className={`rounded-[12px] border border-border bg-surface p-5 ${className}`}>
      {children}
    </Tag>
  )
}

export function SectionTitle({
  title,
  hint,
  action,
}: {
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-[22px] text-text">{title}</h2>
        {hint ? <p className="mt-1 text-base text-muted">{hint}</p> : null}
      </div>
      {action}
    </div>
  )
}

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-soft text-text',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-[#e6f7f8] text-secondary',
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[15px] font-semibold ${badgeTones[tone]}`}
    >
      {children}
    </span>
  )
}

type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const alertTones: Record<AlertTone, { wrap: string; icon: string; label: string }> = {
  info: { wrap: 'border-secondary/30 bg-surface-soft', icon: 'ℹ️', label: 'معلومة' },
  success: { wrap: 'border-success/30 bg-success-soft', icon: '✅', label: 'نجاح' },
  warning: { wrap: 'border-[#e2c65c] bg-warning-soft', icon: '⚠️', label: 'تنبيه' },
  danger: { wrap: 'border-danger/30 bg-danger-soft', icon: '⛔', label: 'خطأ' },
}

export function Alert({
  tone = 'info',
  title,
  children,
}: {
  tone?: AlertTone
  title?: string
  children: ReactNode
}) {
  const t = alertTones[tone]
  return (
    <div className={`rounded-[12px] border px-4 py-3 ${t.wrap}`} role="status">
      <p className="text-[17px] font-semibold text-text">
        <span aria-hidden="true">{t.icon}</span> {title ?? t.label}
      </p>
      <div className="mt-1 text-[16px] text-text/90">{children}</div>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-[12px] border border-dashed border-border bg-surface-soft/50 px-5 py-10 text-center">
      <p className="text-[19px] font-semibold text-text">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-base text-muted">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[8px] bg-surface-soft ${className}`}
      style={style}
    />
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div>
      <div className="flex items-center justify-between text-[15px] text-muted">
        <span>{label}</span>
        <span className="tabular">{clamped}%</span>
      </div>
      <div
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface-soft"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={label}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-semibold text-link underline decoration-2 underline-offset-4">
      {children}
    </Link>
  )
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="block">
      <span className="mb-1 block text-[16px] font-semibold text-text">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[15px] text-muted">{hint}</span> : null}
    </div>
  )
}

export const inputClass =
  'min-h-12 w-full rounded-[8px] border-2 border-control-border bg-surface px-3 py-2 text-[17px] text-text placeholder:text-muted/70'
