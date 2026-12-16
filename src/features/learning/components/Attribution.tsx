import { formats } from '../logic/path'

export function Attribution({
  format,
  year,
}: {
  format: keyof typeof formats
  year?: number | null
}) {
  return (
    <p className="text-base font-semibold leading-7 text-secondary">
      {formats[format]}
      {year != null ? ` · ${year}` : ''}
    </p>
  )
}
