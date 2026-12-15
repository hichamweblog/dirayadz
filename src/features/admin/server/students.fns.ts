import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { requireAdmin } from './guard'

const userIdSchema = z.object({ userId: z.string().uuid() })

export const getStudentDetailsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => userIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const [profile, subscriptions, orders, devices, reports, progress] = await Promise.all([
        admin.supabase
          .from('profiles')
          .select('id, email, full_name, is_suspended, suspended_reason, created_at')
          .eq('id', data.userId)
          .maybeSingle(),
        admin.supabase
          .from('subscriptions')
          .select('id, season_id, source, starts_at, ends_at, is_active, created_at')
          .eq('user_id', data.userId)
          .order('created_at', { ascending: false }),
        admin.supabase
          .from('orders')
          .select(
            'id, reference, payment_method, status, amount_dzd, delivery_fee_dzd, created_at, rejection_reason',
          )
          .eq('user_id', data.userId)
          .order('created_at', { ascending: false })
          .limit(20),
        admin.supabase
          .from('registered_devices')
          .select('id, label, user_agent, last_seen_at, created_at, revoked_at')
          .eq('user_id', data.userId)
          .order('last_seen_at', { ascending: false }),
        admin.supabase
          .from('content_reports')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', data.userId),
        admin.supabase
          .from('user_unit_progress')
          .select('unit_id,last_seen_at,last_tab,reading_completed_at')
          .eq('user_id', data.userId)
          .order('last_seen_at', { ascending: false })
          .limit(5),
      ])

      for (const result of [profile, subscriptions, orders, devices, reports, progress]) {
        if (result.error) throw toAppError(result.error)
      }
      if (!profile.data) throw new AppError('VALIDATION_FAILED', 'الحساب غير موجود')

      return actionSuccess({
        profile: profile.data,
        subscriptions: subscriptions.data ?? [],
        orders: orders.data ?? [],
        devices: devices.data ?? [],
        reportsCount: reports.count ?? 0,
        progress: progress.data ?? [],
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const adminRevokeDeviceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        deviceId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase
        .from('registered_devices')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', data.deviceId)
        .eq('user_id', data.userId)
        .is('revoked_at', null)

      if (error) throw toAppError(error)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'student.device_revoked',
        entity_table: 'registered_devices',
        entity_id: data.deviceId,
        metadata: { user_id: data.userId },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const adminRevokeAllDevicesFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => userIdSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase
        .from('registered_devices')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', data.userId)
        .is('revoked_at', null)

      if (error) throw toAppError(error)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'student.all_devices_revoked',
        entity_table: 'profiles',
        entity_id: data.userId,
        metadata: { user_id: data.userId },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const adminSetSuspensionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        suspend: z.boolean(),
        reason: z.string().trim().max(400).optional(),
      })
      .refine((v) => !v.suspend || (v.reason && v.reason.length >= 4), {
        message: 'اذكر سبب الإيقاف بوضوح',
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      if (data.userId === admin.userId && data.suspend) {
        throw new AppError('VALIDATION_FAILED', 'لا يمكن إيقاف حساب الإدارة الحالي')
      }

      const { error } = await admin.supabase
        .from('profiles')
        .update({
          is_suspended: data.suspend,
          suspended_reason: data.suspend ? (data.reason ?? null) : null,
        })
        .eq('id', data.userId)

      if (error) throw toAppError(error)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: data.suspend ? 'student.suspended' : 'student.unsuspended',
        entity_table: 'profiles',
        entity_id: data.userId,
        metadata: { reason: data.reason ?? null },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
