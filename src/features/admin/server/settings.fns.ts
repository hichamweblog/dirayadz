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
        learningObjective: z.string().trim().max(2000).nullable().optional(),
        officialUnitNumbers: z.array(z.number().int().min(1).max(99)).max(10).optional(),
        isFree: z.boolean(),
        status: z.enum(['draft', 'published', 'archived']),
        position: z.number().int().min(0).max(100),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: existing, error: readError } = await admin.supabase
        .from('units')
        .select('published_at')
        .eq('id', data.unitId)
        .maybeSingle()

      if (readError) throw toAppError(readError)

      const { error } = await admin.supabase
        .from('units')
        .update({
          title_ar: data.title,
          subtitle_ar: data.subtitle,
          ...(data.learningObjective !== undefined
            ? { learning_objective: data.learningObjective }
            : {}),
          ...(data.officialUnitNumbers !== undefined
            ? { official_unit_numbers: data.officialUnitNumbers }
            : {}),
          is_free: data.isFree,
          status: data.status,
          position: data.position,
          published_at:
            data.status === 'published'
              ? (existing?.published_at ?? new Date().toISOString())
              : null,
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

export const publishUnitDraftsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ unitId: z.string().min(2).max(16) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const supabase = admin.supabase
      const nowIso = new Date().toISOString()

      const { data: unitRow, error: unitReadError } = await supabase
        .from('units')
        .select('published_at')
        .eq('id', data.unitId)
        .maybeSingle()
      if (unitReadError) throw toAppError(unitReadError)

      const { error: unitError } = await supabase
        .from('units')
        .update({
          status: 'published',
          published_at: unitRow?.published_at ?? nowIso,
          updated_by: admin.userId,
        })
        .eq('id', data.unitId)
      if (unitError) throw toAppError(unitError)

      const simpleTables = [
        'lesson_blocks',
        'memorization_summaries',
        'content_tables',
        'distinction_tables',
        'flashcards',
      ] as const

      let publishedCount = 0
      for (const table of simpleTables) {
        const { data: updated, error } = await supabase
          .from(table)
          .update({ status: 'published' })
          .eq('unit_id', data.unitId)
          .eq('status', 'draft')
          .eq('is_deleted', false)
          .select('id')
        if (error) throw toAppError(error)
        publishedCount += (updated ?? []).length
      }

      const [draftPractice, draftExams] = await Promise.all([
        supabase
          .from('practice_items')
          .select('id, selection_mode')
          .eq('unit_id', data.unitId)
          .eq('status', 'draft')
          .eq('is_deleted', false),
        supabase
          .from('exam_questions')
          .select('id')
          .eq('unit_id', data.unitId)
          .eq('status', 'draft')
          .eq('is_deleted', false),
      ])
      if (draftPractice.error) throw toAppError(draftPractice.error)
      if (draftExams.error) throw toAppError(draftExams.error)

      const practiceIds = (draftPractice.data ?? []).map((item) => item.id)
      const [practiceKeys, practiceChoices] = practiceIds.length
        ? await Promise.all([
            supabase
              .from('practice_answer_keys')
              .select('practice_id, correct_choice_ids, model_answer')
              .in('practice_id', practiceIds),
            supabase
              .from('practice_choices')
              .select('practice_id, choice_id')
              .in('practice_id', practiceIds),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
          ]
      if (practiceKeys.error) throw toAppError(practiceKeys.error)
      if (practiceChoices.error) throw toAppError(practiceChoices.error)

      const keyByPractice = new Map((practiceKeys.data ?? []).map((key) => [key.practice_id, key]))
      const choiceSetByPractice = new Map<string, Set<string>>()
      for (const choice of practiceChoices.data ?? []) {
        const set = choiceSetByPractice.get(choice.practice_id) ?? new Set<string>()
        set.add(choice.choice_id)
        choiceSetByPractice.set(choice.practice_id, set)
      }

      const validPracticeIds: string[] = []
      let skippedPracticeCount = 0
      for (const item of draftPractice.data ?? []) {
        const key = keyByPractice.get(item.id)
        if (!key) {
          skippedPracticeCount += 1
          continue
        }
        if (item.selection_mode === 'open') {
          if (key.model_answer?.trim()) validPracticeIds.push(item.id)
          else skippedPracticeCount += 1
        } else {
          const availableChoices = choiceSetByPractice.get(item.id) ?? new Set<string>()
          const validChoices =
            availableChoices.size >= 2 &&
            key.correct_choice_ids.length > 0 &&
            key.correct_choice_ids.every((id) => availableChoices.has(id))
          if (validChoices) validPracticeIds.push(item.id)
          else skippedPracticeCount += 1
        }
      }

      if (validPracticeIds.length) {
        const { error } = await supabase
          .from('practice_items')
          .update({ status: 'published' })
          .in('id', validPracticeIds)
        if (error) throw toAppError(error)
        publishedCount += validPracticeIds.length
      }

      const examIds = (draftExams.data ?? []).map((item) => item.id)
      const subs = examIds.length
        ? await supabase
            .from('exam_sub_questions')
            .select('id, question_id')
            .in('question_id', examIds)
            .eq('is_deleted', false)
        : { data: [], error: null }
      if (subs.error) throw toAppError(subs.error)

      const subIds = (subs.data ?? []).map((sub) => sub.id)
      const modelAnswers = subIds.length
        ? await supabase
            .from('exam_model_answers')
            .select('sub_question_id, model_answer')
            .in('sub_question_id', subIds)
        : { data: [], error: null }
      if (modelAnswers.error) throw toAppError(modelAnswers.error)

      const answeredSubs = new Set(
        (modelAnswers.data ?? [])
          .filter((ans) => Boolean(ans.model_answer?.trim()))
          .map((ans) => ans.sub_question_id),
      )
      const subsByExam = new Map<string, string[]>()
      for (const sub of subs.data ?? []) {
        const list = subsByExam.get(sub.question_id) ?? []
        list.push(sub.id)
        subsByExam.set(sub.question_id, list)
      }

      const validExamIds: string[] = []
      let skippedExamCount = 0
      for (const examId of examIds) {
        const children = subsByExam.get(examId) ?? []
        if (children.length > 0 && children.every((subId) => answeredSubs.has(subId))) {
          validExamIds.push(examId)
        } else {
          skippedExamCount += 1
        }
      }

      if (validExamIds.length) {
        const { error } = await supabase
          .from('exam_questions')
          .update({ status: 'published' })
          .in('id', validExamIds)
        if (error) throw toAppError(error)
        publishedCount += validExamIds.length
      }

      const audit = await supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'unit.published_drafts',
        entity_table: 'units',
        entity_id: data.unitId,
        metadata: { publishedCount, skippedPracticeCount, skippedExamCount },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ publishedCount, skippedPracticeCount, skippedExamCount })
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
