import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getAuthContext } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { assertOwner, requireAdmin } from './guard'

export const getAdminGateFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await getAuthContext()
    if (!context) return { allowed: false as const, reason: 'AUTH_REQUIRED' as const }

    const { data, error } = await context.supabase
      .from('admin_roles')
      .select('role')
      .eq('user_id', context.userId)
      .maybeSingle()

    if (error) throw toAppError(error)
    if (!data) return { allowed: false as const, reason: 'ADMIN_REQUIRED' as const }

    return {
      allowed: true as const,
      role: data.role,
      aal2: context.aal === 'aal2',
      email: context.email,
    }
  } catch {
    return { allowed: false as const, reason: 'DATABASE_UNAVAILABLE' as const }
  }
})

export const getAdminDashboardFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const supabase = admin.supabase

    const [students, subscriptions, orders, reports, vouchers, units] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase
        .from('subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabase.from('orders').select('status'),
      supabase.from('content_reports').select('status'),
      supabase.from('vouchers').select('status'),
      supabase.from('units').select('id, status, is_free, app_number, title_ar').order('position'),
    ])

    for (const result of [students, subscriptions, orders, reports, vouchers, units]) {
      if (result.error) throw toAppError(result.error)
    }

    const orderRows = orders.data ?? []
    const voucherRows = vouchers.data ?? []

    return actionSuccess({
      role: admin.role,
      students: students.count ?? 0,
      activeSubscriptions: subscriptions.count ?? 0,
      pendingOrders: orderRows.filter((row) => row.status === 'pending_review').length,
      approvedOrders: orderRows.filter((row) => row.status === 'approved').length,
      openReports: (reports.data ?? []).filter(
        (row) => row.status === 'new' || row.status === 'reviewing',
      ).length,
      vouchers: {
        available: voucherRows.filter((row) => row.status === 'available').length,
        reserved: voucherRows.filter((row) => row.status === 'reserved').length,
        active: voucherRows.filter((row) => row.status === 'active').length,
        redeemed: voucherRows.filter((row) => row.status === 'redeemed').length,
        revoked: voucherRows.filter((row) => row.status === 'revoked').length,
      },
      units: units.data ?? [],
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const updateUnitMetaFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        unitId: z.string().min(2).max(16),
        title: z.string().trim().min(3).max(200),
        subtitle: z.string().trim().max(200).nullable(),
        isFree: z.boolean(),
        status: z.enum(['draft', 'published', 'archived']),
        position: z.number().int().min(0).max(100),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase
        .from('units')
        .update({
          title_ar: data.title,
          subtitle_ar: data.subtitle,
          is_free: data.isFree,
          status: data.status,
          position: data.position,
          published_at: data.status === 'published' ? new Date().toISOString() : null,
          updated_by: admin.userId,
        })
        .eq('id', data.unitId)

      if (error) throw toAppError(error)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'unit.updated',
        entity_table: 'units',
        entity_id: data.unitId,
        metadata: {
          title: data.title,
          subtitle: data.subtitle,
          status: data.status,
          isFree: data.isFree,
          position: data.position,
        },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const createUnitFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        id: z
          .string()
          .trim()
          .regex(/^U[0-9]{2,3}$/, 'صيغة المعرّف مثل U01 أو U19'),
        appNumber: z.number().int().min(1).max(99),
        title: z.string().trim().min(3).max(200),
        subtitle: z.string().trim().max(200).nullable().default(null),
        officialUnitNumbers: z.array(z.number().int().min(1).max(99)).default([]),
        isFree: z.boolean().default(false),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const slug = `unit-${String(data.appNumber).padStart(2, '0')}`
      const { error } = await admin.supabase.from('units').insert({
        id: data.id,
        slug,
        app_number: data.appNumber,
        title_ar: data.title,
        subtitle_ar: data.subtitle,
        official_unit_numbers: data.officialUnitNumbers,
        is_free: data.isFree,
        status: 'draft',
        position: data.appNumber,
        created_by: admin.userId,
        updated_by: admin.userId,
      })

      if (error) throw toAppError(error)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'unit.created',
        entity_table: 'units',
        entity_id: data.id,
        metadata: { title: data.title, appNumber: data.appNumber, isFree: data.isFree },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ id: data.id })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listReportsFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const [reports, profiles] = await Promise.all([
      admin.supabase
        .from('content_reports')
        .select('id, user_id, unit_id, tab, item_id, kind, message, status, admin_note, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      admin.supabase.from('profiles').select('id, email'),
    ])

    for (const result of [reports, profiles]) {
      if (result.error) throw toAppError(result.error)
    }

    const emails = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.email]))

    return actionSuccess({
      reports: (reports.data ?? []).map((report) => ({
        ...report,
        email: emails.get(report.user_id) ?? null,
      })),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const updateReportStatusFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        status: z.enum(['new', 'reviewing', 'fixed', 'rejected']),
        adminNote: z.string().trim().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase
        .from('content_reports')
        .update({
          status: data.status,
          admin_note: data.adminNote ?? null,
          resolved_at:
            data.status === 'fixed' || data.status === 'rejected' ? new Date().toISOString() : null,
        })
        .eq('id', data.reportId)

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'report.status_updated',
        entity_table: 'content_reports',
        entity_id: data.reportId,
        metadata: { status: data.status },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getAdminSettingsFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const [seasons, plan, payment] = await Promise.all([
      admin.supabase.from('seasons').select('*').order('starts_on', { ascending: false }),
      admin.supabase.from('plans').select('*'),
      admin.supabase.from('app_settings').select('key, value').eq('key', 'payment').maybeSingle(),
    ])

    for (const result of [seasons, plan, payment]) {
      if (result.error) throw toAppError(result.error)
    }

    return actionSuccess({
      seasons: seasons.data ?? [],
      plans: plan.data ?? [],
      payment: (payment.data?.value ?? {}) as Record<string, string>,
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const updateSeasonSettingsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        seasonId: z.string().uuid(),
        enrollmentOpen: z.boolean(),
        messageAr: z.string().trim().max(400).nullable(),
        endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      assertOwner(admin)

      const { error } = await admin.supabase
        .from('seasons')
        .update({
          enrollment_open: data.enrollmentOpen,
          message_ar: data.messageAr,
          ends_on: data.endsOn,
        })
        .eq('id', data.seasonId)

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'season.updated',
        entity_table: 'seasons',
        entity_id: data.seasonId,
        metadata: { enrollmentOpen: data.enrollmentOpen, endsOn: data.endsOn },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const updatePlanPriceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        planId: z.string().uuid(),
        priceDzd: z.number().int().min(0).max(100000),
        deliveryFeeDzd: z.number().int().min(0).max(10000),
        isActive: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      assertOwner(admin)

      const { error } = await admin.supabase
        .from('plans')
        .update({
          price_dzd: data.priceDzd,
          delivery_fee_dzd: data.deliveryFeeDzd,
          is_active: data.isActive,
        })
        .eq('id', data.planId)

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'plan.updated',
        entity_table: 'plans',
        entity_id: data.planId,
        metadata: {
          priceDzd: data.priceDzd,
          deliveryFeeDzd: data.deliveryFeeDzd,
          isActive: data.isActive,
        },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const updatePaymentSettingsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        ccpAccount: z.string().trim().max(60),
        ccpKey: z.string().trim().max(10),
        baridimobPhone: z.string().trim().max(20),
        instructionsAr: z.string().trim().max(1000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      assertOwner(admin)

      const { error } = await admin.supabase.from('app_settings').upsert({
        key: 'payment',
        value: data,
        updated_by: admin.userId,
        updated_at: new Date().toISOString(),
      })

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'payment_settings.updated',
        entity_table: 'app_settings',
        entity_id: 'payment',
        metadata: {
          ccpConfigured: Boolean(data.ccpAccount && data.ccpKey),
          baridimobConfigured: Boolean(data.baridimobPhone),
          instructionsUpdated: Boolean(data.instructionsAr),
        },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listStudentsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z.object({ query: z.string().trim().max(120).optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      let query = admin.supabase
        .from('profiles')
        .select('id', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(30)

      if (data.query) query = query.ilike('email', `%${data.query}%`)

      const { data: profiles, error, count } = await query
      if (error) throw toAppError(error)

      const ids = (profiles ?? []).map((profile) => profile.id)
      const details = ids.length
        ? await admin.supabase
            .from('profiles')
            .select('id, email, full_name, is_suspended, created_at')
            .in('id', ids)
        : { data: [], error: null }

      if (details.error) throw toAppError(details.error)

      const subscriptions = ids.length
        ? await admin.supabase
            .from('subscriptions')
            .select('user_id, ends_at, is_active, source')
            .in('user_id', ids)
            .eq('is_active', true)
        : { data: [], error: null }

      if (subscriptions.error) throw toAppError(subscriptions.error)

      return actionSuccess({
        total: count ?? 0,
        students: (details.data ?? []).map((profile) => ({
          ...profile,
          subscription: subscriptions.data?.find((row) => row.user_id === profile.id) ?? null,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
