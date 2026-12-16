import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getAuthContext } from '#/features/auth/server/session'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { isMissingSchemaResource } from '#/lib/supabase/optional-schema'
import { bounds, studentsFilter } from '../logic/queues'
import {
  brandSettingsSchema,
  methodologyFrameworksPayloadSchema,
  parseBrandSettings,
  parseMethodologyFrameworks,
} from '../logic/settings'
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

    const [students, subscriptions, orders, reports, available, reserved, units] =
      await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase
          .from('subscriptions')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .gt('ends_at', new Date().toISOString()),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending_review'),
        supabase
          .from('content_reports')
          .select('id', { count: 'exact', head: true })
          .in('status', ['new', 'reviewing']),
        supabase
          .from('vouchers')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'available'),
        supabase
          .from('vouchers')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'reserved'),
        supabase
          .from('units')
          .select('id, status, is_free, app_number, title_ar, official_unit_numbers, video_url')
          .eq('is_deleted', false)
          .order('position'),
      ])

    for (const result of [students, subscriptions, orders, reports, available, reserved, units]) {
      if (result.error) throw toAppError(result.error)
    }

    return actionSuccess({
      role: admin.role,
      students: students.count ?? 0,
      activeSubscriptions: subscriptions.count ?? 0,
      pendingOrders: orders.count ?? 0,
      openReports: reports.count ?? 0,
      vouchers: {
        available: available.count ?? 0,
        reserved: reserved.count ?? 0,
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
        learningObjective: z.string().trim().max(2000).nullable().optional(),
        officialUnitNumbers: z.array(z.number().int().min(1).max(99)).max(10).optional(),
        isFree: z.boolean(),
        status: z.enum(['draft', 'in_review', 'published', 'archived']),
        position: z.number().int().min(0).max(100),
        expectedUpdatedAt: z.string().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_update_unit_meta', {
        p_unit_id: data.unitId,
        p_title: data.title,
        p_subtitle: data.subtitle,
        p_learning_objective: data.learningObjective ?? null,
        p_update_learning_objective: data.learningObjective !== undefined,
        p_official_unit_numbers: data.officialUnitNumbers ?? [],
        p_update_official_numbers: data.officialUnitNumbers !== undefined,
        p_is_free: data.isFree,
        p_status: data.status,
        p_position: data.position,
        ...(data.expectedUpdatedAt !== undefined
          ? { p_expected_updated_at: data.expectedUpdatedAt }
          : {}),
      })
      if (error) throw toAppError(error)
      const parsed = z
        .object({ ok: z.literal(true), updated_at: z.string().optional() })
        .parse(result)
      return actionSuccess({ ok: true, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

const publishResultSchema = z.object({
  publishedCount: z.number().int().nonnegative(),
  skippedPracticeCount: z.number().int().nonnegative(),
  skippedExamCount: z.number().int().nonnegative(),
})

export const publishUnitDraftsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ unitId: z.string().min(2).max(16) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_publish_unit_drafts', {
        p_unit_id: data.unitId,
      })
      if (error) throw toAppError(error)
      return actionSuccess(publishResultSchema.parse(result))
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
      const { data: result, error } = await admin.supabase.rpc('cms_create_unit', {
        p_id: data.id,
        p_app_number: data.appNumber,
        p_title: data.title,
        p_subtitle: data.subtitle,
        p_official_unit_numbers: data.officialUnitNumbers,
        p_is_free: data.isFree,
      })
      if (error) throw toAppError(error)
      const parsed = z.object({ id: z.string() }).parse(result)
      return actionSuccess({ id: parsed.id })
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
    const [seasons, plan, settings] = await Promise.all([
      admin.supabase.from('seasons').select('*').order('starts_on', { ascending: false }),
      admin.supabase.from('plans').select('*'),
      admin.supabase
        .from('app_settings')
        .select('key, value')
        .in('key', ['payment', 'brand', 'methodology_frameworks']),
    ])

    for (const result of [seasons, plan, settings]) {
      if (result.error) throw toAppError(result.error)
    }

    const byKey = new Map((settings.data ?? []).map((row) => [row.key, row.value]))

    return actionSuccess({
      seasons: seasons.data ?? [],
      plans: plan.data ?? [],
      payment: (byKey.get('payment') ?? {}) as Record<string, string>,
      brand: parseBrandSettings(byKey.get('brand')),
      methodologyFrameworks: parseMethodologyFrameworks(byKey.get('methodology_frameworks')),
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
        baridimobRip: z.string().trim().max(30),
        ccpAccount: z.string().trim().max(60),
        ccpKey: z.string().trim().max(10),
        ccpHolderName: z.string().trim().max(120),
        ccpWilaya: z.string().trim().max(80),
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
          baridimobRipConfigured: Boolean(data.baridimobRip),
          ccpConfigured: Boolean(data.ccpAccount && data.ccpKey),
          ccpHolderConfigured: Boolean(data.ccpHolderName && data.ccpWilaya),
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

export const updateBrandSettingsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => brandSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      assertOwner(admin)

      const { error } = await admin.supabase.from('app_settings').upsert({
        key: 'brand',
        value: data,
        updated_by: admin.userId,
        updated_at: new Date().toISOString(),
      })

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'brand_settings.updated',
        entity_table: 'app_settings',
        entity_id: 'brand',
        metadata: { subtitleAr: data.subtitleAr },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const updateMethodologyFrameworksFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => methodologyFrameworksPayloadSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      assertOwner(admin)

      const { error } = await admin.supabase.from('app_settings').upsert({
        key: 'methodology_frameworks',
        value: data,
        updated_by: admin.userId,
        updated_at: new Date().toISOString(),
      })

      if (error) throw toAppError(error)
      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'methodology_frameworks.updated',
        entity_table: 'app_settings',
        entity_id: 'methodology_frameworks',
        metadata: {
          total: data.frameworks.length,
          approvedCount: data.frameworks.filter((f) => f.approved).length,
        },
      })
      if (audit.error) throw toAppError(audit.error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listStudentsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => studentsFilter.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      let query = admin.supabase
        .from('profiles')
        .select('id,email,full_name,is_suspended,created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .order('id')
        .range(...bounds(data.page))

      if (data.query) query = query.ilike('email', `%${data.query}%`)
      if (data.account) query = query.eq('is_suspended', data.account === 'suspended')

      const { data: profiles, error, count } = await query
      if (error) throw toAppError(error)

      const ids = (profiles ?? []).map((profile) => profile.id)
      const subscriptions = ids.length
        ? await admin.supabase
            .from('subscriptions')
            .select('user_id, ends_at, is_active, source')
            .in('user_id', ids)
            .eq('is_active', true)
            .gt('ends_at', new Date().toISOString())
        : { data: [], error: null }

      if (subscriptions.error) throw toAppError(subscriptions.error)

      return actionSuccess({
        total: count ?? 0,
        students: (profiles ?? []).map((profile) => ({
          ...profile,
          subscription: subscriptions.data?.find((row) => row.user_id === profile.id) ?? null,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

const unitVideoSchema = z.object({
  unitId: z.string().regex(/^U\d{2}$/),
  videoUrl: z
    .string()
    .trim()
    .url('يرجى إدخال رابط فيديو صالح')
    .max(500)
    .refine((value) => value.startsWith('https://'), 'يجب أن يبدأ رابط الفيديو بـ https://')
    .nullable(),
  expectedUpdatedAt: z.string().nullable().optional(),
})

export const saveUnitVideoFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => unitVideoSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_set_unit_video', {
        p_unit_id: data.unitId,
        p_video_url: data.videoUrl,
        ...(data.expectedUpdatedAt !== undefined
          ? { p_expected_updated_at: data.expectedUpdatedAt }
          : {}),
      })
      if (error) {
        if (isMissingSchemaResource(error)) {
          throw new AppError(
            'SCHEMA_OUTDATED',
            'حفظ رابط فيديو الدرس يتطلب تطبيق ترحيل البنية الرباعية أولًا.',
          )
        }
        throw toAppError(error)
      }
      const parsed = z
        .object({ ok: z.literal(true), updated_at: z.string().nullable().optional() })
        .parse(result)
      return actionSuccess({ ok: true, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })
