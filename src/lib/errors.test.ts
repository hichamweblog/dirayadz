import { expect, it, vi } from 'vite-plus/test'
import { actionFailure, appErrorMessage, toAppError } from './errors'

it('keeps learning availability errors free of internal content and database details', () => {
  const messages = [
    appErrorMessage('ANSWER_KEY_MISSING'),
    appErrorMessage('CONTENT_GAP'),
    appErrorMessage('SCHEMA_OUTDATED'),
    appErrorMessage('CONFIGURATION_MISSING'),
  ].join(' ')

  expect(messages).not.toMatch(/مفتاح|مفاتيح|قاعدة البيانات|ترحيل|لوحة المحتوى|إعدادات الخادم/)
})

it('maps structured database messages without exposing database details', () => {
  const result = actionFailure({ message: 'ORDER_NOT_REVIEWABLE', details: 'private details' })
  expect(result).toMatchObject({ ok: false, code: 'ORDER_NOT_REVIEWABLE' })
  expect(JSON.stringify(result)).not.toContain('private details')

  const conflict = actionFailure({ message: 'CONCURRENT_EDIT' })
  expect(conflict).toMatchObject({ ok: false, code: 'CONCURRENT_EDIT' })
})

it('classifies missing database tables as an outdated schema', () => {
  expect(toAppError({ code: 'PGRST205', message: 'Could not find the table' }).code).toBe(
    'SCHEMA_OUTDATED',
  )
  expect(toAppError({ code: '42P01', message: 'relation does not exist' }).code).toBe(
    'SCHEMA_OUTDATED',
  )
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
