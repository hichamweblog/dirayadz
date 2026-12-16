import { describe, expect, it } from 'vite-plus/test'
import { actionSuccess } from '#/lib/errors'
import { requestSessionStart } from './session-start'

describe('requestSessionStart', () => {
  it('returns a successful session response unchanged', async () => {
    const payload = { sessionId: 'session-1' }

    await expect(
      requestSessionStart(() => Promise.resolve(actionSuccess(payload))),
    ).resolves.toEqual({ ok: true, data: payload })
  })

  it('converts a rejected network request into a retryable failure', async () => {
    const response = await requestSessionStart(() => Promise.reject(new Error('Failed to fetch')))

    expect(response).toMatchObject({ ok: false, code: 'DATABASE_UNAVAILABLE' })
  })
})
