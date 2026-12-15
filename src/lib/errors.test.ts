import { expect, it } from 'vite-plus/test'
import { actionFailure } from './errors'

it('maps structured database messages without exposing database details', () => {
  const result = actionFailure({ message: 'ORDER_NOT_REVIEWABLE', details: 'private details' })
  expect(result).toMatchObject({ ok: false, code: 'ORDER_NOT_REVIEWABLE' })
  expect(JSON.stringify(result)).not.toContain('private details')
})
