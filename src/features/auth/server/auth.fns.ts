import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { createSupabaseServerClient } from '#/lib/supabase/server'

const exchangeCodeSchema = z.object({
  code: z.string().min(1),
})

export const exchangeOAuthCodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => exchangeCodeSchema.parse(input))
  .handler(async ({ data }) => {
    const supabase = createSupabaseServerClient()
    const { error } = await supabase.auth.exchangeCodeForSession(data.code)

    if (error) {
      throw new Error(error.message)
    }

    return { ok: true as const }
  })

export const getAuthSessionFn = createServerFn({ method: 'GET' }).handler(async () => {
  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    return { authenticated: false as const }
  }

  return {
    authenticated: true as const,
    userId: data.claims.sub,
    email: typeof data.claims.email === 'string' ? data.claims.email : null,
    aal: typeof data.claims.aal === 'string' ? data.claims.aal : null,
  }
})

export const signOutLocalFn = createServerFn({ method: 'POST' }).handler(async () => {
  const supabase = createSupabaseServerClient()
  await supabase.auth.signOut({ scope: 'local' })
  return { ok: true as const }
})
