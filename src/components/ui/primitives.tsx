import { Link } from '@tanstack/react-router'
import { type CSSProperties, cloneElement, isValidElement, type ReactNode, useId } from 'react'

type ButtonTone = 'primary' | 'secondary' | 'ghost' | 'danger' | 'yellow'

const toneClasses: Record<ButtonTone, string> = {
  primary: 'border-2 border-text bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'border-2 border-text bg-surface text-text hover:bg-accent-yellow',
  yellow: 'border-2 border-text bg-accent-yellow text-text hover:brightness-95',
  ghost: 'border-2 border-transparent bg-transparent text-link hover:bg-surface-soft',
  danger: 'border-2 border-text bg-danger text-on-primary hover:brightness-95',
}

const raised =
  'shadow-hard-sm motion-safe:hover:-translate-x-0.5 motion-safe:hover:-translate-y-0.5 hover:shadow-hard motion-safe:active:translate-x-0.5 motion-safe:active:translate-y-0.5 active:shadow-none'

const base =
  'inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-control px-5 text-[17px] font-semibold transition-[transform,box-shadow,background-color,color] disabled:cursor-not-allowed disabled:opacity-60'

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
  const height =
    size === 'lg' || tone === 'primary'
      ? 'min-h-[52px] py-2'
      : size === 'sm'
        ? 'min-h-12 text-base px-3'
        : ''
  const depth = tone === 'ghost' ? '' : raised
  return (
    <button
      type={type}
      className={`${base} ${height} ${toneClasses[tone]} ${depth} ${className}`}
      {...rest}
    >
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
  return <Tag className={`study-panel min-w-0 p-4 sm:p-5 ${className}`}>{children}</Tag>
}

export function SectionTitle({
  title,
  hint,
  action,
}: {
  title: string
  hint?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="border-s-4 border-accent-yellow ps-3 text-[22px] text-text">{title}</h2>
        {hint ? <p className="mt-1 ps-3 text-base text-muted">{hint}</p> : null}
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
  info: 'bg-secondary-soft text-secondary',
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border-2 border-text px-3 py-1 text-[15px] font-semibold ${badgeTones[tone]}`}
    >
      {tone !== 'neutral' ? <StatusIcon tone={tone} /> : null}
      {children}
    </span>
  )
}

type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const alertTones: Record<AlertTone, { wrap: string; icon: string; label: string }> = {
  info: { wrap: 'bg-surface-soft', icon: 'M12 11v5m0-9v.5', label: 'معلومة' },
  success: { wrap: 'bg-success-soft', icon: 'M7.5 12l3 3 6-6', label: 'نجاح' },
  warning: { wrap: 'bg-warning-soft', icon: 'M12 7v6m0 3v.5', label: 'تنبيه' },
  danger: { wrap: 'bg-danger-soft', icon: 'M9 9l6 6m0-6-6 6', label: 'خطأ' },
}

function StatusIcon({ tone }: { tone: AlertTone }) {
  return (
    <svg
      aria-hidden="true"
      className="size-5 shrink-0"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d={alertTones[tone].icon} />
    </svg>
  )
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
    <div
      className={`rounded-card border-2 border-text px-4 py-3 shadow-hard-sm ${t.wrap}`}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <p className="flex items-center gap-2 text-[17px] font-semibold text-text">
        <StatusIcon tone={tone} /> {title ?? t.label}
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
    <div className="rounded-card border-2 border-dashed border-control-border bg-surface-soft/50 px-5 py-10 text-center">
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
        className="mt-1 h-3.5 w-full overflow-hidden rounded-full border-2 border-text bg-surface"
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
  const generated = useId()
  const control =
    isValidElement<{ id?: string; 'aria-describedby'?: string }>(children) &&
    typeof children.type === 'string' &&
    ['input', 'textarea', 'select'].includes(children.type)
      ? children
      : null
  const id = control?.props.id ?? generated
  const hintId = `${generated}-hint`
  const caption = <span className="mb-1 block text-base font-semibold text-text">{label}</span>
  return (
    <div className="min-w-0">
      {control ? (
        <>
          <label htmlFor={id}>{caption}</label>
          {cloneElement(control, {
            id,
            'aria-describedby':
              [control.props['aria-describedby'], hint && hintId].filter(Boolean).join(' ') ||
              undefined,
          })}
        </>
      ) : (
        <fieldset className="min-w-0">
          <legend>{caption}</legend>
          {children}
        </fieldset>
      )}
      {hint ? (
        <span id={hintId} className="mt-1 block text-base text-muted">
          {hint}
        </span>
      ) : null}
    </div>
  )
}

export const inputClass =
  'min-h-12 w-full rounded-control border-2 border-control-border bg-surface px-3 py-2 text-[17px] text-text placeholder:text-muted/70 focus:shadow-hard-sm'
