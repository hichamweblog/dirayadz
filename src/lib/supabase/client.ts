import { createBrowserClient } from '@supabase/ssr'
import { getPublicEnv } from '#/lib/env'
import type { Database } from './database.types'

let browserClient: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createSupabaseBrowserClient() {
  if (browserClient) return browserClient
  const { url, publishableKey } = getPublicEnv()
  browserClient = createBrowserClient<Database>(url, publishableKey)
  return browserClient
}
