import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { assertAccessible, getActiveSeason, loadUnitAccess } from './access'

const tabSchema = z.enum(['lesson', 'review', 'practice', 'exam'])

export async function activityPosition(
  context: Awaited<ReturnType<typeof requireUser>>,
  seasonId: string,
  unitId: string,
  tab: 'practice' | 'exam',
) {
  const { data, error } = await context.supabase
    .from('user_unit_progress')
    .select('last_item_id')
    .eq('season_id', seasonId)
    .eq('user_id', context.userId)
    .eq('unit_id', unitId)
    .eq('last_tab', tab)
    .maybeSingle()
  if (error) throw toAppError(error)
  return {
    scope: `diraya:${context.userId}:${seasonId}:${unitId}:${tab}`,
    lastItemId: data?.last_item_id ?? null,
  }
}

const touchSchema = z.object({
  unitId: z.string().min(2).max(16),
  tab: tabSchema,
  itemId: z.string().max(64).nullable().optional(),
})

export const touchProgressFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => touchSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { error } = await context.supabase.rpc(
        'touch_unit_progress',
        data.itemId
          ? { p_unit_id: data.unitId, p_tab: data.tab, p_item_id: data.itemId }
          : { p_unit_id: data.unitId, p_tab: data.tab },
      )
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const completeReadingFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ unitId: z.string().min(2).max(16) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)
      assertAccessible(access)
      const season = await getActiveSeason(context.supabase)

      const { error } = await context.supabase.from('user_unit_progress').upsert(
        {
          user_id: context.userId,
          season_id: season.id,
          unit_id: data.unitId,
          last_tab: 'lesson',
          reading_completed_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,season_id,unit_id' },
      )

      if (error) throw toAppError(error)
      return actionSuccess({ completedAt: new Date().toISOString() })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const completeSectionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({ unitId: z.string().min(2).max(16), sectionId: z.string().min(2).max(64) })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)
      assertAccessible(access)
      const season = await getActiveSeason(context.supabase)

      const { error } = await context.supabase.from('user_section_progress').upsert(
        {
          user_id: context.userId,
          season_id: season.id,
          unit_id: data.unitId,
          section_id: data.sectionId,
        },
        { onConflict: 'user_id,season_id,section_id' },
      )

      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
