import { describe, expect, it } from 'vite-plus/test'
import { evaluateLaunchReadiness } from './launch-readiness'

describe('launch readiness checks', () => {
  it('fails when required public environment or support channels are missing', () => {
    const result = evaluateLaunchReadiness({
      supabaseUrl: undefined,
      supabasePublishableKey: undefined,
      supportEmail: undefined,
      supportWhatsApp: undefined,
      supportTelegram: undefined,
      voucherSecretsConfigured: false,
      serverKeyConfigured: false,
      observabilityEnabled: true,
    })

    expect(result.ready).toBe(false)
    expect(result.failures).toContain('missing-supabase-public-env')
    expect(result.failures).toContain('missing-support-channel')
    expect(result.failures).toContain('missing-supabase-server-key')
  })

  it('passes once public configuration and at least one support channel are configured', () => {
    const result = evaluateLaunchReadiness({
      supabaseUrl: 'https://example.supabase.co',
      supabasePublishableKey: 'sb_publishable_test',
      supportEmail: 'support@example.com',
      supportWhatsApp: undefined,
      supportTelegram: undefined,
      voucherSecretsConfigured: true,
      serverKeyConfigured: true,
      observabilityEnabled: true,
    })

    expect(result.ready).toBe(true)
  })
})
