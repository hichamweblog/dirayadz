import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { pctRatio } from '#/features/admin/logic/cms'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { requireAdmin } from './guard'

const ORDER_STATUSES = [
  'awaiting_payment',
  'pending_review',
  'approved',
  'rejected',
  'cancelled',
] as const

const TARGET_SUBSCRIBERS = 2000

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
        promoSubs,
        approvedOrders,
        codShipments,
        recentPracticeRows,
        recentExamRows,
        recentReviewRows,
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
          .from('subscriptions')
          .select('id', { count: 'exact', head: true })
          .in('source', ['voucher', 'promo'])
          .gte('created_at', since),
        admin.supabase
          .from('orders')
          .select('payment_method, amount_dzd')
          .eq('status', 'approved')
          .gte('created_at', since),
        admin.supabase.from('cod_shipments').select('status').gte('created_at', since),
        admin.supabase
          .from('practice_attempts')
          .select('unit_id, practice_item_id, is_correct')
          .gte('created_at', since)
          .limit(2000),
        admin.supabase
          .from('exam_attempts')
          .select('unit_id')
          .gte('attempted_at', since)
          .limit(2000),
        admin.supabase
          .from('fsrs_review_logs')
          .select('card_id, rating')
          .gte('reviewed_at', since)
          .limit(2000),
        admin.supabase
          .from('content_reports')
          .select('id', { count: 'exact', head: true })
          .in('status', ['new', 'reviewing']),
        admin.supabase
          .from('units')
          .select('id, app_number, title_ar, status')
          .eq('is_deleted', false),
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
        promoSubs,
        approvedOrders,
        codShipments,
        recentPracticeRows,
        recentExamRows,
        recentReviewRows,
        openReports,
        unitRows,
        ...orderCounts,
      ]
      for (const result of results) {
        if (result.error) throw toAppError(result.error)
      }

      const revenueByMethod = { ccp: 0, baridimob: 0, cod: 0 }
      for (const order of approvedOrders.data ?? []) {
        revenueByMethod[order.payment_method] += order.amount_dzd
      }

      const codRows = codShipments.data ?? []
      const codDelivered = codRows.filter((row) => row.status === 'delivered').length
      const codReturned = codRows.filter((row) => row.status === 'returned').length
      const codReturnRatePct = pctRatio(codReturned, codDelivered + codReturned)

      const unitTitleById = new Map(
        (unitRows.data ?? []).map((u) => [
          u.id,
          `${String(u.app_number).padStart(2, '0')} — ${u.title_ar}`,
        ]),
      )

      const unitActivity = new Map<string, number>()
      const practiceStats = new Map<string, { unitId: string; total: number; wrong: number }>()
      for (const row of recentPracticeRows.data ?? []) {
        unitActivity.set(row.unit_id, (unitActivity.get(row.unit_id) ?? 0) + 1)
        if (row.is_correct !== null) {
          const stat = practiceStats.get(row.practice_item_id) ?? {
            unitId: row.unit_id,
            total: 0,
            wrong: 0,
          }
          stat.total += 1
          if (!row.is_correct) stat.wrong += 1
          practiceStats.set(row.practice_item_id, stat)
        }
      }
      for (const row of recentExamRows.data ?? []) {
        unitActivity.set(row.unit_id, (unitActivity.get(row.unit_id) ?? 0) + 1)
      }

      const cardHardness = new Map<string, { total: number; struggle: number }>()
      for (const row of recentReviewRows.data ?? []) {
        const current = cardHardness.get(row.card_id) ?? { total: 0, struggle: 0 }
        current.total += 1
        if (row.rating === 'again' || row.rating === 'hard') current.struggle += 1
        cardHardness.set(row.card_id, current)
      }

      const topUnits = [...unitActivity.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([unitId, attempts]) => ({
          unitId,
          title: unitTitleById.get(unitId) ?? unitId,
          attempts,
        }))

      const hardestPractice = [...practiceStats.entries()]
        .filter(([, s]) => s.wrong > 0)
        .sort((a, b) => b[1].wrong - a[1].wrong)
        .slice(0, 5)
        .map(([id, s]) => ({
          id,
          unitId: s.unitId,
          wrong: s.wrong,
          total: s.total,
          errorRatePct: pctRatio(s.wrong, s.total),
        }))

      const hardestCards = [...cardHardness.entries()]
        .filter(([, s]) => s.struggle > 0)
        .sort((a, b) => b[1].struggle - a[1].struggle)
        .slice(0, 5)
        .map(([id, s]) => ({
          id,
          struggle: s.struggle,
          total: s.total,
          struggleRatePct: pctRatio(s.struggle, s.total),
        }))

      const [hardestPracticeRows, hardestCardRows] = await Promise.all([
        hardestPractice.length > 0
          ? admin.supabase
              .from('practice_items')
              .select('id, prompt')
              .in(
                'id',
                hardestPractice.map((item) => item.id),
              )
          : Promise.resolve({ data: [], error: null }),
        hardestCards.length > 0
          ? admin.supabase
              .from('flashcards')
              .select('id, front')
              .in(
                'id',
                hardestCards.map((card) => card.id),
              )
          : Promise.resolve({ data: [], error: null }),
      ])
      if (hardestPracticeRows.error) throw toAppError(hardestPracticeRows.error)
      if (hardestCardRows.error) throw toAppError(hardestCardRows.error)
      const practicePromptById = new Map(
        (hardestPracticeRows.data ?? []).map((row) => [row.id, row.prompt]),
      )
      const cardFrontById = new Map((hardestCardRows.data ?? []).map((row) => [row.id, row.front]))

      const orderStatusCounts = ORDER_STATUSES.map((status, index) => ({
        status,
        count: orderCounts[index]?.count ?? 0,
      }))
      const unitStatusCounts = { draft: 0, in_review: 0, published: 0, archived: 0 }
      for (const row of unitRows.data ?? []) unitStatusCounts[row.status] += 1

      const totalStudents = students.count ?? 0
      const activeSubsCount = activeSubscriptions.count ?? 0

      return actionSuccess({
        days: data.days,
        generatedAt: generatedAt.toISOString(),
        students: totalStudents,
        newStudents: newStudents.count ?? 0,
        activeSubscriptions: activeSubsCount,
        conversionRatePct: pctRatio(activeSubsCount, totalStudents),
        targetSubscribers: TARGET_SUBSCRIBERS,
        targetProgressPct: pctRatio(activeSubsCount, TARGET_SUBSCRIBERS),
        promoRedemptions: promoSubs.count ?? 0,
        revenueByMethod,
        codReturnRatePct,
        codDelivered,
        codReturned,
        openReports: openReports.count ?? 0,
        orders: orderStatusCounts,
        activity: {
          practiceAttempts: (recentPracticeRows.data ?? []).length,
          examAttempts: (recentExamRows.data ?? []).length,
          flashcardReviews: (recentReviewRows.data ?? []).length,
        },
        topUnits,
        hardestPractice: hardestPractice.map((item) => ({
          ...item,
          prompt: practicePromptById.get(item.id) ?? null,
        })),
        hardestCards: hardestCards.map((card) => ({
          ...card,
          front: cardFrontById.get(card.id) ?? null,
        })),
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
