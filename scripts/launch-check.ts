import { evaluateLaunchReadiness } from '../src/lib/launch-readiness'
import { normalizeExternalSupportUrl, normalizeSupportEmail } from '../src/lib/support-links'

const env = process.env
const result = evaluateLaunchReadiness({
  supabaseUrl: env.VITE_SUPABASE_URL,
  supabasePublishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
  supportEmail: normalizeSupportEmail(env.VITE_SUPPORT_EMAIL) ?? undefined,
  supportWhatsApp: normalizeExternalSupportUrl(env.VITE_SUPPORT_WHATSAPP_URL) ?? undefined,
  supportTelegram: normalizeExternalSupportUrl(env.VITE_SUPPORT_TELEGRAM_URL) ?? undefined,
  voucherSecretsConfigured: Boolean(
    env.VOUCHER_HMAC_SECRET && env.VOUCHER_ENCRYPTION_KEY && env.VOUCHER_ENCRYPTION_KEY_VERSION,
  ),
  observabilityEnabled: true,
})

if (result.failures.length > 0) {
  console.error('Launch readiness failures:')
  for (const failure of result.failures) console.error(`- ${failure}`)
  process.exitCode = 1
} else {
  console.log('Launch configuration prerequisites passed.')
  console.log('External OAuth, MFA, payment, RLS and backup checks remain manual.')
}
