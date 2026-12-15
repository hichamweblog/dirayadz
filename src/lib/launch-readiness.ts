export type LaunchReadinessInput = {
  supabaseUrl: string | undefined
  supabasePublishableKey: string | undefined
  supportEmail: string | undefined
  supportWhatsApp: string | undefined
  supportTelegram: string | undefined
  voucherSecretsConfigured: boolean
  serverKeyConfigured: boolean
  observabilityEnabled: boolean
}

export type LaunchReadinessResult = {
  ready: boolean
  failures: string[]
  warnings: string[]
}

export function evaluateLaunchReadiness(input: LaunchReadinessInput): LaunchReadinessResult {
  const failures: string[] = []
  const warnings: string[] = []
  if (!input.serverKeyConfigured) failures.push('missing-supabase-server-key')

  if (!input.supabaseUrl || !input.supabasePublishableKey) {
    failures.push('missing-supabase-public-env')
  }
  if (!input.supportEmail && !input.supportWhatsApp && !input.supportTelegram) {
    failures.push('missing-support-channel')
  }
  if (!input.voucherSecretsConfigured) {
    failures.push('missing-voucher-secrets')
  }
  if (!input.observabilityEnabled) {
    failures.push('observability-disabled')
  }

  return { ready: failures.length === 0, failures, warnings }
}
