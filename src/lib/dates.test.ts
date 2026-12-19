import { describe, expect, it } from 'vite-plus/test'
import {
  daysUntil,
  formatArabicDate,
  formatArabicDateTime,
  seasonEndInstant,
  startOfAlgiersDay,
} from './dates'

describe('Algiers day handling', () => {
  it('starts the day at midnight Algiers time (UTC+1)', () => {
    const start = startOfAlgiersDay(new Date('2026-12-13T22:30:00Z'))
    expect(start.toISOString()).toBe('2026-12-12T23:00:00.000Z')
  })

  it('formats dates with Western digits', () => {
    const formatted = formatArabicDate('2026-12-13T10:00:00Z')
    expect(formatted).toMatch(/[0-9]/)
    expect(formatted).not.toMatch(/[\u0660-\u0669]/)
  })

  it('formats date-times consistently with Western digits', () => {
    const formatted = formatArabicDateTime('2026-12-13T10:00:00Z')
    expect(formatted).toMatch(/[0-9]/)
    expect(formatted).not.toMatch(/[\u0660-\u0669]/)
  })

  it('treats the season as ending at the end of 30 June', () => {
    expect(seasonEndInstant('2027-06-30').toISOString()).toBe('2027-06-30T22:59:59.000Z')
  })

  it('counts whole days until a deadline', () => {
    expect(daysUntil('2027-01-01T00:00:00Z', new Date('2026-12-30T00:00:00Z'))).toBe(2)
  })
})
