import { describe, expect, it } from 'vite-plus/test'

describe('toolchain smoke test', () => {
  it('runs Vitest through Vite+', () => {
    expect(1 + 1).toBe(2)
  })
})
