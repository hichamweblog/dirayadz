import { expect, it, vi } from 'vite-plus/test'
import { actionFailure } from './errors'

it('maps structured database messages without exposing database details', () => {
  const result = actionFailure({ message: 'ORDER_NOT_REVIEWABLE', details: 'private details' })
  expect(result).toMatchObject({ ok: false, code: 'ORDER_NOT_REVIEWABLE' })
  expect(JSON.stringify(result)).not.toContain('private details')

  const conflict = actionFailure({ message: 'CONCURRENT_EDIT' })
  expect(conflict).toMatchObject({ ok: false, code: 'CONCURRENT_EDIT' })
})

it('logs unexpected UNKNOWN errors server-side without leaking raw messages to client', () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    const result = actionFailure(new Error('Invalid API key'))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('UNKNOWN')
      expect(result.message).not.toContain('Invalid API key')
    }
    expect(spy).toHaveBeenCalledWith('[AppError:UNKNOWN]', 'UNKNOWN: Invalid API key')
  } finally {
    spy.mockRestore()
  }
})
