import { createServerFn } from '@tanstack/react-start'
import { type BrandSettings, parseBrandSettings } from '#/features/admin/logic/settings'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { createSupabaseServerClient } from '#/lib/supabase/server'

export type LandingUnit = {
  id: string
  appNumber: number
  title: string
  isFree: boolean
  officialUnitNumbers: number[]
}

export type LandingData = {
  brand: BrandSettings
  units: LandingUnit[]
  season: {
    nameAr: string
    endsOn: string
    enrollmentOpen: boolean
    messageAr: string | null
  } | null
  priceDzd: number | null
  deliveryFeeDzd: number | null
}

/**
 * Public marketing payload: published unit catalogue, active season, price and public brand copy.
 * No lesson, flashcard, practice or exam content is included.
 */
export const getLandingFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const supabase = createSupabaseServerClient()
    const [unitsResult, seasonResult, plansResult, brandResult] = await Promise.all([
      supabase
        .from('units')
        .select('id, app_number, title_ar, is_free, official_unit_numbers')
        .eq('status', 'published')
        .eq('is_deleted', false)
        .order('position', { ascending: true }),
      supabase
        .from('seasons')
        .select('id, name_ar, ends_on, enrollment_open, message_ar')
        .eq('is_active', true)
        .maybeSingle(),
      supabase.from('plans').select('season_id, price_dzd, delivery_fee_dzd').eq('is_active', true),
      supabase.from('app_settings').select('value').eq('key', 'brand').maybeSingle(),
    ])

    if (unitsResult.error) throw toAppError(unitsResult.error)
    if (seasonResult.error) throw toAppError(seasonResult.error)
    if (plansResult.error) throw toAppError(plansResult.error)
    if (brandResult.error) throw toAppError(brandResult.error)

    const brand = parseBrandSettings(brandResult.data?.value)
    const units = (unitsResult.data ?? []).map<LandingUnit>((unit) => ({
      id: unit.id,
      appNumber: unit.app_number,
      title: unit.title_ar,
      isFree: unit.is_free,
      officialUnitNumbers: unit.official_unit_numbers ?? [],
    }))
    if (!seasonResult.data) {
      return actionSuccess({
        brand,
        units,
        season: null,
        priceDzd: null as number | null,
        deliveryFeeDzd: null,
      })
    }

    const activePlan = (plansResult.data ?? []).find((p) => p.season_id === seasonResult.data?.id)

    return actionSuccess({
      brand,
      units,
      season: {
        nameAr: seasonResult.data.name_ar,
        endsOn: seasonResult.data.ends_on,
        enrollmentOpen: seasonResult.data.enrollment_open,
        messageAr: seasonResult.data.message_ar,
      },
      priceDzd: activePlan?.price_dzd ?? null,
      deliveryFeeDzd: activePlan?.delivery_fee_dzd ?? null,
    })
  } catch (error) {
    return actionFailure(error)
  }
})
