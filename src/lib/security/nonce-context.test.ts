import { afterEach, describe, expect, it } from 'vite-plus/test'
import { currentCspNonce, resetNonceStore, setNonceStore } from './nonce-context'

describe('nonce-context', () => {
  afterEach(() => resetNonceStore())

  it('is undefined until the server installs a store', () => {
    expect(currentCspNonce()).toBeUndefined()
  })

  it('reads the value installed by the server entry', () => {
    let value: string | undefined = 'abc'
    setNonceStore({
      get: () => value,
    })
    expect(currentCspNonce()).toBe('abc')
    value = undefined
    expect(currentCspNonce()).toBeUndefined()
  })
})
