/**
 * Date helpers. Storage is always UTC; student-facing day boundaries and
 * formatting use Africa/Algiers (UTC+1, no DST).
 */
export const APP_TIME_ZONE = 'Africa/Algiers'
const ALGIERS_OFFSET = '+01:00'

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Returns the Algiers calendar day for a moment, e.g. `2027-03-14`. */
export function algiersDayKey(moment: Date = new Date()): string {
  return dayKeyFormatter.format(moment)
}

/** UTC instant corresponding to 00:00 Algiers time of the given moment's day. */
export function startOfAlgiersDay(moment: Date = new Date()): Date {
  return new Date(`${algiersDayKey(moment)}T00:00:00${ALGIERS_OFFSET}`)
}

export function addDays(moment: Date, days: number): Date {
  const next = new Date(moment.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

const arabicDateFormatter = new Intl.DateTimeFormat('ar-DZ', {
  timeZone: APP_TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function formatArabicDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(date.getTime())) return ''
  return arabicDateFormatter.format(date)
}

const arabicDateTimeFormatter = new Intl.DateTimeFormat('ar-DZ', {
  timeZone: APP_TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function formatArabicDateTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(date.getTime())) return ''
  return arabicDateTimeFormatter.format(date)
}

/** End-of-season instant used for Season Pass validity (June 30, 23:59:59 Algiers). */
export function seasonEndInstant(endsOn: string): Date {
  const nextDay = new Date(`${endsOn}T00:00:00${ALGIERS_OFFSET}`)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  return new Date(nextDay.getTime() - 1000)
}

export function daysUntil(iso: string | Date, now: Date = new Date()): number {
  const target = typeof iso === 'string' ? new Date(iso) : iso
  const ms = target.getTime() - now.getTime()
  return Math.ceil(ms / (1000 * 60 * 60 * 24))
}
