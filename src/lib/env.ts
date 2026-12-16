import { z } from 'zod'
import { normalizeExternalSupportUrl, normalizeSupportEmail } from './support-links'

/**
 * Environment access for Workers + local dev.
 *
 * - Public values (project URL, publishable key) come from `VITE_*` and are
 *   safe to ship to the browser.
 * - Server secrets come from Worker bindings/secrets exposed through
 *   `process.env` (nodejs_compat) or `.dev.vars` locally. They are never
 *   imported into client bundles.
 */
function read(name: string): string | undefined {
  const fromImportMeta = (import.meta.env as unknown as Record<string, string | undefined>)[name]
  const runtimeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env
  const raw = fromImportMeta ?? runtimeEnv?.[name]
  const value = typeof raw === 'string' ? raw.trim() : undefined
  if (!value) return undefined
  return value
}

const publicEnvSchema = z.object({
  url: z.string().url(),
  publishableKey: z.string().min(20),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>

let cachedPublic: PublicEnv | null = null

export function getPublicEnv(): PublicEnv {
  if (cachedPublic) return cachedPublic
  const parsed = publicEnvSchema.safeParse({
    url: read('VITE_SUPABASE_URL'),
    publishableKey: read('VITE_SUPABASE_PUBLISHABLE_KEY'),
  })
  if (!parsed.success) {
    throw new Error('ENV_MISSING_PUBLIC_SUPABASE')
  }
  cachedPublic = parsed.data
  return cachedPublic
}

export function getSecretKey(): string | null {
  return read('SUPABASE_SECRET_KEY') ?? null
}

export function getVoucherSecrets(): {
  hmacSecret: string
  encryptionKey: string
  keyVersion: string
} | null {
  const hmacSecret = read('VOUCHER_HMAC_SECRET')
  const encryptionKey = read('VOUCHER_ENCRYPTION_KEY')
  if (!hmacSecret || !encryptionKey) return null
  return {
    hmacSecret,
    encryptionKey,
    keyVersion: read('VOUCHER_ENCRYPTION_KEY_VERSION') ?? 'v1',
  }
}

export const SUPPORT_LINKS = {
  whatsapp: normalizeExternalSupportUrl(read('VITE_SUPPORT_WHATSAPP_URL')),
  telegram: normalizeExternalSupportUrl(read('VITE_SUPPORT_TELEGRAM_URL')),
  email: normalizeSupportEmail(read('VITE_SUPPORT_EMAIL')),
} as const
