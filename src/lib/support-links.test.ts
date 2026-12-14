import { describe, expect, it } from 'vite-plus/test'
import { normalizeExternalSupportUrl, normalizeSupportEmail } from './support-links'

describe('support link normalization', () => {
  it('accepts only HTTPS external support URLs', () => {
    expect(normalizeExternalSupportUrl('https://wa.me/123456789')).toBe('https://wa.me/123456789')
    expect(normalizeExternalSupportUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeExternalSupportUrl('http://example.com/support')).toBeNull()
  })

  it('returns null for missing or malformed email support addresses', () => {
    expect(normalizeSupportEmail('support@dirayadz.com')).toBe('support@dirayadz.com')
    expect(normalizeSupportEmail('not-an-email')).toBeNull()
  })
})
