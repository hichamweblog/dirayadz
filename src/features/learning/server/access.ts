import {
  type AccessReason,
  canAccessUnit,
  isSubscriptionActive,
  unitAccessReason,
} from '#/features/access/logic/entitlement'
import type { SupabaseServer } from '#/features/auth/server/session'
import { AppError, toAppError } from '#/lib/errors'

export type ActiveSeason = {
  id: string
  nameAr: string
  endsOn: string
  enrollmentOpen: boolean
  messageAr: string | null
}

export async function isOwnerAccount(supabase: SupabaseServer, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('admin_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .maybeSingle()

  if (error) throw toAppError(error)
  return Boolean(data)
}

export function visibleStatuses(isOwner: boolean): ('draft' | 'in_review' | 'published')[] {
  return isOwner ? ['draft', 'in_review', 'published'] : ['published']
}

export async function getActiveSeason(supabase: SupabaseServer): Promise<ActiveSeason> {
  const { data, error } = await supabase
    .from('seasons')
    .select('id, name_ar, ends_on, enrollment_open, message_ar')
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw toAppError(error)
  if (!data) throw new AppError('NO_ACTIVE_SEASON')
  return {
    id: data.id,
    nameAr: data.name_ar,
    endsOn: data.ends_on,
    enrollmentOpen: data.enrollment_open,
    messageAr: data.message_ar,
  }
}

export async function getSubscription(
  supabase: SupabaseServer,
  userId: string,
  seasonId: string,
): Promise<{ startsAt: string; endsAt: string; isActive: boolean; source: string } | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('starts_at, ends_at, is_active, source')
    .eq('user_id', userId)
    .eq('season_id', seasonId)
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw toAppError(error)
  if (!data) return null
  return {
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    isActive: isSubscriptionActive(data.ends_at),
    source: data.source,
  }
}

export type UnitRecord = {
  id: string
  slug: string
  app_number: number
  title_ar: string
  subtitle_ar: string | null
  learning_objective: string | null
  official_unit_numbers: number[] | null
  is_free: boolean
  status: 'draft' | 'in_review' | 'published' | 'archived'
  position: number
}

export async function loadUnit(supabase: SupabaseServer, unitId: string): Promise<UnitRecord> {
  const { data, error } = await supabase
    .from('units')
    .select(
      'id, slug, app_number, title_ar, subtitle_ar, learning_objective, official_unit_numbers, is_free, status, position',
    )
    .eq('id', unitId)
    .eq('is_deleted', false)
    .maybeSingle()

  if (error) throw toAppError(error)
  if (!data) throw new AppError('UNIT_NOT_FOUND')
  return data
}

export type UnitAccess = {
  unit: UnitRecord
  accessible: boolean
  reason: AccessReason
  hasActiveSubscription: boolean
  isOwner: boolean
  season: ActiveSeason | null
}

export async function loadUnitAccess(
  supabase: SupabaseServer,
  userId: string,
  unitId: string,
): Promise<UnitAccess> {
  const [unit, isOwner] = await Promise.all([
    loadUnit(supabase, unitId),
    isOwnerAccount(supabase, userId),
  ])

  let season: ActiveSeason | null = null
  let hasActiveSubscription = false

  try {
    season = await getActiveSeason(supabase)
    const subscription = await getSubscription(supabase, userId, season.id)
    hasActiveSubscription = subscription?.isActive ?? false
  } catch (error) {
    if (toAppError(error).code !== 'NO_ACTIVE_SEASON') throw error
  }

  const input = {
    isFree: unit.is_free,
    isPublished: unit.status === 'published',
    hasActiveSubscription,
    isOwner,
  }

  return {
    unit,
    accessible: canAccessUnit(input),
    reason: unitAccessReason(input),
    hasActiveSubscription,
    isOwner,
    season,
  }
}

export function assertAccessible(access: UnitAccess): void {
  if (!access.accessible) {
    throw new AppError(access.reason === 'unpublished' ? 'UNIT_NOT_FOUND' : 'UNIT_LOCKED')
  }
}
