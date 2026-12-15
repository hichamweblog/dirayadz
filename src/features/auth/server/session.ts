import { getCookies, getRequest, setCookie } from '@tanstack/react-start/server'
import { describeUserAgent } from '#/features/devices/logic/device-label'
import { AppError, toAppError } from '#/lib/errors'
import { createSupabaseServerClient } from '#/lib/supabase/server'

export const DEVICE_COOKIE = 'diraya_device'
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export type SupabaseServer = ReturnType<typeof createSupabaseServerClient>

export type AuthContext = {
  supabase: SupabaseServer
  userId: string
  email: string | null
  aal: string
  /** جلسة الرموز (JWT claim session_id) لربط الجهاز بجلسة دخول واحدة. */
  authSessionId: string | null
}

export function readDeviceCookie(): string | null {
  const value = getCookies()[DEVICE_COOKIE]
  return value && value.length === 36 ? value : null
}

export function writeDeviceCookie(deviceId: string): void {
  setCookie(DEVICE_COOKIE, deviceId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
    maxAge: DEVICE_COOKIE_MAX_AGE,
  })
}

export async function getAuthContext(): Promise<AuthContext | null> {
  try {
    const supabase = createSupabaseServerClient()
    const { data, error } = await supabase.auth.getClaims()
    const claims = data?.claims
    if (error || !claims || typeof claims.sub !== 'string') return null
    return {
      supabase,
      userId: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : null,
      aal: typeof claims.aal === 'string' ? claims.aal : 'aal1',
      authSessionId:
        typeof claims.session_id === 'string' && claims.session_id.length > 0
          ? claims.session_id
          : null,
    }
  } catch (error) {
    throw toAppError(error)
  }
}

export async function requireUser(options: { allowUnregisteredDevice?: boolean } = {}) {
  const context = await getAuthContext()
  if (!context) throw new AppError('AUTH_REQUIRED')

  const { data: profile, error: profileError } = await context.supabase
    .from('profiles')
    .select('id, is_suspended')
    .eq('id', context.userId)
    .maybeSingle()

  if (profileError) throw toAppError(profileError)
  if (profile?.is_suspended) throw new AppError('ACCOUNT_SUSPENDED')

  const deviceId = readDeviceCookie()
  if (!deviceId) {
    if (options.allowUnregisteredDevice) return { ...context, deviceId: null }
    throw new AppError('DEVICE_NOT_REGISTERED')
  }

  const { data: device, error: deviceError } = await context.supabase
    .from('registered_devices')
    .select('id, revoked_at, auth_session_id')
    .eq('id', deviceId)
    .eq('user_id', context.userId)
    .maybeSingle()

  if (deviceError) throw toAppError(deviceError)
  if (!device || device.revoked_at) throw new AppError('DEVICE_REVOKED')

  // نبضة الجهاز تربط السجل بجلسة الرموز الحالية: إعادة الدخول من نفس المتصفّح
  // لا تُغلق الوصول، بينما يبقى الجهاز الملغى مرفوضاً.
  void context.supabase
    .from('registered_devices')
    .update({
      last_seen_at: new Date().toISOString(),
      ...(context.authSessionId ? { auth_session_id: context.authSessionId } : {}),
    })
    .eq('id', deviceId)
    .then(({ error }) => {
      if (error) console.warn('device heartbeat failed', error.message)
    })

  return { ...context, deviceId }
}

export function requestUserAgent(): string | null {
  try {
    return getRequest().headers.get('user-agent')
  } catch {
    return null
  }
}

export function requestIp(): string | null {
  try {
    const headers = getRequest().headers
    return (
      headers.get('cf-connecting-ip') ??
      headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      null
    )
  } catch {
    return null
  }
}

/**
 * Registers the current browser as a device. Returns `limit` when the account
 * already has four devices — the user must choose one to remove; nothing is
 * evicted automatically.
 */
export async function registerCurrentDevice(
  supabase: SupabaseServer,
  userId: string,
  authSessionId: string | null = null,
): Promise<{ status: 'registered'; deviceId: string } | { status: 'limit' }> {
  const { count, error: countError } = await supabase
    .from('registered_devices')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('revoked_at', null)

  if (countError) throw toAppError(countError)
  if ((count ?? 0) >= 4) return { status: 'limit' }

  const deviceId = crypto.randomUUID()
  const userAgent = requestUserAgent()
  const { error } = await supabase.from('registered_devices').insert({
    id: deviceId,
    user_id: userId,
    label: describeUserAgent(userAgent),
    user_agent: userAgent,
    auth_session_id: authSessionId,
  })

  if (error) {
    if (error.message.includes('DEVICE_LIMIT_REACHED')) return { status: 'limit' }
    throw toAppError(error)
  }

  writeDeviceCookie(deviceId)
  return { status: 'registered', deviceId }
}
