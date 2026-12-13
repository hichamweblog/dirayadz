import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'

const deviceIdSchema = z.object({ deviceId: z.string().uuid() })

export const listDevicesFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser({ allowUnregisteredDevice: true })
    const { data, error } = await context.supabase
      .from('registered_devices')
      .select('id, label, user_agent, last_seen_at, created_at, revoked_at')
      .eq('user_id', context.userId)
      .order('last_seen_at', { ascending: false })

    if (error) throw toAppError(error)

    return actionSuccess({
      currentDeviceId: context.deviceId,
      devices: (data ?? []).filter((device) => !device.revoked_at),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const renameDeviceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    deviceIdSchema.extend({ label: z.string().trim().min(2).max(40) }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser({ allowUnregisteredDevice: true })
      const { error } = await context.supabase
        .from('registered_devices')
        .update({ label: data.label })
        .eq('id', data.deviceId)
        .eq('user_id', context.userId)
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const revokeDeviceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deviceIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser({ allowUnregisteredDevice: true })
      const { error } = await context.supabase
        .from('registered_devices')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', data.deviceId)
        .eq('user_id', context.userId)
      if (error) throw toAppError(error)
      return actionSuccess({
        revoked: data.deviceId,
        isCurrent: data.deviceId === context.deviceId,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const revokeAllDevicesFn = createServerFn({ method: 'POST' }).handler(async () => {
  try {
    const context = await requireUser({ allowUnregisteredDevice: true })
    const { error } = await context.supabase
      .from('registered_devices')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', context.userId)
      .is('revoked_at', null)
    if (error) throw toAppError(error)

    await context.supabase.auth.signOut({ scope: 'global' })
    return actionSuccess({ ok: true })
  } catch (error) {
    return actionFailure(error)
  }
})
