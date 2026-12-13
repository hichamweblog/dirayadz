import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { requireAdmin } from './guard'

const ORDER_STATUSES = [
  'awaiting_payment',
  'pending_review',
  'approved',
  'rejected',
  'cancelled',
] as const

const rangeSchema = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
})

export const getAdminAuditFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => rangeSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString()
      const { data: rows, error } = await admin.supabase
        .from('admin_audit_logs')
        .select('id, actor_id, action, entity_table, entity_id, metadata, created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(150)

      if (error) throw toAppError(error)

      const actorIds = [
        ...new Set(
          (rows ?? []).map((row) => row.actor_id).filter((id): id is string => id !== null),
        ),
      ]
      const profilesResult = actorIds.length
        ? await admin.supabase.from('profiles').select('id, email, full_name').in('id', actorIds)
        : { data: [], error: null }

      if (profilesResult.error) throw toAppError(profilesResult.error)
      const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]))

      return actionSuccess({
        days: data.days,
        logs: (rows ?? []).map((row) => ({
          ...row,
          actorName: row.actor_id ? (profiles.get(row.actor_id)?.full_name ?? null) : null,
          actorEmail: row.actor_id ? (profiles.get(row.actor_id)?.email ?? null) : null,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getAdminAnalyticsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => rangeSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const generatedAt = new Date()
      const since = new Date(generatedAt.getTime() - data.days * 24 * 60 * 60 * 1000).toISOString()
      const sinceDate = since.slice(0, 10)
      const until = generatedAt.toISOString()

      const [
        students,
        newStudents,
        activeSubscriptions,
        recentPractice,
        recentExams,
        recentReviews,
        openReports,
        unitRows,
        ...orderCounts
      ] = await Promise.all([
        admin.supabase.from('profiles').select('id', { count: 'exact', head: true }),
        admin.supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', since),
        admin.supabase
          .from('subscriptions')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .lte('starts_at', until)
          .gte('ends_at', until),
        admin.supabase
          .from('practice_attempts')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', since),
        admin.supabase
          .from('exam_attempts')
          .select('id', { count: 'exact', head: true })
          .gte('attempted_at', since),
        admin.supabase
          .from('fsrs_review_logs')
          .select('id', { count: 'exact', head: true })
          .gte('reviewed_at', since),
        admin.supabase
          .from('content_reports')
          .select('id', { count: 'exact', head: true })
          .in('status', ['new', 'reviewing']),
        admin.supabase.from('units').select('status').eq('is_deleted', false),
        ...ORDER_STATUSES.map((status) =>
          admin.supabase
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('status', status)
            .gte('created_at', since),
        ),
      ])

      const results = [
        students,
        newStudents,
        activeSubscriptions,
        recentPractice,
        recentExams,
        recentReviews,
        openReports,
        unitRows,
        ...orderCounts,
      ]
      for (const result of results) {
        if (result.error) throw toAppError(result.error)
      }

      const orderStatusCounts = ORDER_STATUSES.map((status, index) => ({
        status,
        count: orderCounts[index]?.count ?? 0,
      }))
      const unitStatusCounts = { draft: 0, published: 0, archived: 0 }
      for (const row of unitRows.data ?? []) unitStatusCounts[row.status] += 1

      return actionSuccess({
        days: data.days,
        generatedAt: generatedAt.toISOString(),
        students: students.count ?? 0,
        newStudents: newStudents.count ?? 0,
        activeSubscriptions: activeSubscriptions.count ?? 0,
        openReports: openReports.count ?? 0,
        orders: orderStatusCounts,
        activity: {
          practiceAttempts: recentPractice.count ?? 0,
          examAttempts: recentExams.count ?? 0,
          flashcardReviews: recentReviews.count ?? 0,
        },
        content: {
          units: unitStatusCounts,
          total: (unitRows.data ?? []).length,
        },
        since: sinceDate,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
