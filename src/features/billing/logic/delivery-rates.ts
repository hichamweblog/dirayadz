import { z } from 'zod'

const yalidineCommuneFeeSchema = z.object({
  commune_id: z.number().int().positive(),
  commune_name: z.string().trim().min(1),
  express_home: z.number().int().nonnegative(),
  express_desk: z.number().int().nonnegative(),
})

const yalidineFeeResponseSchema = z.object({
  from_wilaya_name: z.string().trim().min(1),
  to_wilaya_name: z.string().trim().min(1),
  per_commune: z.record(z.string(), yalidineCommuneFeeSchema),
})

export type ImportedYalidineRate = {
  toWilayaId: number
  toWilayaName: string
  communeId: number
  communeName: string
  expressHomeDzd: number
  expressDeskDzd: number
}

export type DeliveryRateOption = {
  communeId: number
  communeName: string
  homeDzd: number
  deskDzd: number
}

export function getYalidineRetryDelayMs(
  retryAfter: string | null,
  attempt: number,
  now = Date.now(),
): number {
  const maxAutomaticWaitMs = 60 * 60 * 1000
  const seconds = Number(retryAfter)
  const retryAt = retryAfter ? Date.parse(retryAfter) : Number.NaN
  const requestedWaitMs =
    retryAfter?.trim() && Number.isFinite(seconds)
      ? Math.max(seconds * 1000, 0)
      : Number.isFinite(retryAt)
        ? Math.max(retryAt - now, 0)
        : null

  if (requestedWaitMs !== null) {
    if (requestedWaitMs > maxAutomaticWaitMs) {
      throw new Error('Yalidine requested a retry delay longer than one hour')
    }
    return requestedWaitMs
  }

  return Math.min(30_000 * 2 ** attempt, 120_000)
}

export function parseYalidineFeeResponse(
  toWilayaId: number,
  payload: unknown,
): ImportedYalidineRate[] {
  const parsed = yalidineFeeResponseSchema.parse(payload)
  if (parsed.from_wilaya_name.toLowerCase() !== 'tlemcen') {
    throw new Error('Yalidine fee response has an unexpected origin wilaya')
  }

  const rates = Object.entries(parsed.per_commune).map(([key, fee]) => {
    if (Number(key) !== fee.commune_id) {
      throw new Error('Yalidine fee response contains a mismatched commune identifier')
    }
    return {
      toWilayaId,
      toWilayaName: parsed.to_wilaya_name,
      communeId: fee.commune_id,
      communeName: fee.commune_name,
      expressHomeDzd: fee.express_home,
      expressDeskDzd: fee.express_desk,
    }
  })

  if (rates.length === 0 || new Set(rates.map((rate) => rate.communeId)).size !== rates.length) {
    throw new Error('Yalidine fee response contains no communes or duplicate identifiers')
  }

  return rates.sort((left, right) => left.communeId - right.communeId)
}

export function lookupDeliveryFee(
  rates: readonly DeliveryRateOption[],
  communeId: string,
  deliveryType: 'home' | 'office',
): number | null {
  const rate = rates.find((item) => item.communeId === Number(communeId))
  if (!rate) return null
  return deliveryType === 'home' ? rate.homeDzd : rate.deskDzd
}
