import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { getCookies, setCookie } from '@tanstack/react-start/server'
import { getPublicEnv, getSecretKey } from '#/lib/env'
import type { Database } from './database.types'

/**
 * Request-scoped Supabase client carrying the student's cookies (PKCE + SSR).
 * Never share this instance between requests.
 */
export function createSupabaseServerClient() {
  const { url, publishableKey } = getPublicEnv()

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        const cookies = getCookies()
        return Object.entries(cookies).map(([name, value]) => ({ name, value }))
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          setCookie(name, value, options)
        }
      },
    },
  })
}

/**
 * Privileged client. Only for explicitly authorized server-side operations
 * (one-time curriculum import, batch voucher generation). Never used to serve
 * student requests on behalf of a user.
 */
export function createSupabaseAdminClient() {
  const secret = getSecretKey()
  if (!secret) return null
  const { url } = getPublicEnv()
  return createClient<Database>(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'X-Client-Info': 'diraya-server-admin' } },
  })
}
