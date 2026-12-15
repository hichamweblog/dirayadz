import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { isSubscriptionActive } from '#/features/access/logic/entitlement'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { createSupabaseServerClient } from '#/lib/supabase/server'
import {
  DEVICE_COOKIE,
  getAuthContext,
  readDeviceCookie,
  registerCurrentDevice,
  requireUser,
} from './session'

const exchangeCodeSchema = z.object({ code: z.string().min(1) })

export const exchangeOAuthCodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => exchangeCodeSchema.parse(input))
  .handler(async ({ data }) => {
    const supabase = createSupabaseServerClient()
    const { data: session, error } = await supabase.auth.exchangeCodeForSession(data.code)
    if (error) throw new AppError('AUTH_REQUIRED', error.message)

    const userId = session.user?.id
    if (!userId) throw new AppError('AUTH_REQUIRED')

    const { data: claims } = await supabase.auth.getClaims()
    const authSessionId =
      typeof claims?.claims?.session_id === 'string' ? claims.claims.session_id : null
    const registration = await registerCurrentDevice(supabase, userId, authSessionId)
    return {
      ok: true as const,
      deviceStatus: registration.status,
      deviceId: registration.status === 'registered' ? registration.deviceId : null,
    }
  })

export const getAuthSessionFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await getAuthContext()
    if (!context) return { authenticated: false as const }

    const [profileResult, roleResult, seasonResult] = await Promise.all([
      context.supabase
        .from('profiles')
        .select('full_name, avatar_url, is_suspended')
        .eq('id', context.userId)
        .maybeSingle(),
      context.supabase
        .from('admin_roles')
        .select('role')
        .eq('user_id', context.userId)
        .maybeSingle(),
      context.supabase
        .from('seasons')
        .select('id, name_ar, ends_on')
        .eq('is_active', true)
        .maybeSingle(),
    ])

    const season = seasonResult.data
    let subscriptionEndsAt: string | null = null
    if (season) {
      const { data: subscription } = await context.supabase
        .from('subscriptions')
        .select('ends_at')
        .eq('user_id', context.userId)
        .eq('season_id', season.id)
        .eq('is_active', true)
        .maybeSingle()
      subscriptionEndsAt =
        subscription && isSubscriptionActive(subscription.ends_at) ? subscription.ends_at : null
    }

    const deviceCookie = readDeviceCookie()
    let deviceRegistered = false
    if (deviceCookie) {
      const { data: device } = await context.supabase
        .from('registered_devices')
        .select('id')
        .eq('id', deviceCookie)
        .eq('user_id', context.userId)
        .is('revoked_at', null)
        .maybeSingle()
      deviceRegistered = Boolean(device)
    }

    return {
      authenticated: true as const,
      deviceRegistered,
      userId: context.userId,
      email: context.email,
      name: profileResult.data?.full_name ?? null,
      avatarUrl: profileResult.data?.avatar_url ?? null,
      suspended: profileResult.data?.is_suspended ?? false,
      aal: context.aal,
      role: roleResult.data?.role ?? null,
      season: season ? { id: season.id, nameAr: season.name_ar, endsOn: season.ends_on } : null,
      subscriptionEndsAt,
    }
  } catch (error) {
    const appError = toAppError(error)
    return { authenticated: false as const, loadError: appError.code }
  }
})

export const signOutLocalFn = createServerFn({ method: 'POST' }).handler(async () => {
  const supabase = createSupabaseServerClient()
  await supabase.auth.signOut({ scope: 'local' })
  const { deleteCookie } = await import('@tanstack/react-start/server')
  deleteCookie(DEVICE_COOKIE, { path: '/' })
  return actionSuccess({ ok: true })
})

export const registerThisDeviceFn = createServerFn({ method: 'POST' }).handler(async () => {
  try {
    const context = await requireUser({ allowUnregisteredDevice: true })
    const result = await registerCurrentDevice(
      context.supabase,
      context.userId,
      context.authSessionId,
    )
    if (result.status === 'limit') return actionFailure(new AppError('DEVICE_LIMIT_REACHED'))
    return actionSuccess({ deviceId: result.deviceId })
  } catch (error) {
    return actionFailure(error)
  }
})

export const updateProfileNameFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ fullName: z.string().trim().min(2).max(80) }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser({ allowUnregisteredDevice: true })
      const { error } = await context.supabase
        .from('profiles')
        .update({ full_name: data.fullName })
        .eq('id', context.userId)
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
