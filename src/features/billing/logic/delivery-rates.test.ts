import { describe, expect, it } from 'vite-plus/test'
import {
  getYalidineRetryDelayMs,
  lookupDeliveryFee,
  parseYalidineFeeResponse,
} from './delivery-rates'

describe('Yalidine retry timing', () => {
  it('honors the server Retry-After duration in seconds', () => {
    expect(getYalidineRetryDelayMs('3273', 0, 0)).toBe(3_273_000)
  })

  it('uses bounded exponential backoff when Retry-After is absent', () => {
    expect(getYalidineRetryDelayMs(null, 0, 0)).toBe(30_000)
    expect(getYalidineRetryDelayMs(null, 5, 0)).toBe(120_000)
  })
})

describe('Yalidine fee response parsing', () => {
  const response = {
    from_wilaya_name: 'Tlemcen',
    to_wilaya_name: 'Oran',
    per_commune: {
      '3101': {
        commune_id: 3101,
        commune_name: 'Oran',
        express_home: 600,
        express_desk: 500,
      },
      '3102': {
        commune_id: 3102,
        commune_name: 'Gdyel',
        express_home: 700,
        express_desk: 600,
      },
    },
  }

  it('normalizes the object-keyed fees with their destination identifiers', () => {
    expect(parseYalidineFeeResponse(31, response)).toEqual([
      {
        toWilayaId: 31,
        toWilayaName: 'Oran',
        communeId: 3101,
        communeName: 'Oran',
        expressHomeDzd: 600,
        expressDeskDzd: 500,
      },
      {
        toWilayaId: 31,
        toWilayaName: 'Oran',
        communeId: 3102,
        communeName: 'Gdyel',
        expressHomeDzd: 700,
        expressDeskDzd: 600,
      },
    ])
  })

  it('rejects a response whose object key disagrees with its commune identifier', () => {
    expect(() =>
      parseYalidineFeeResponse(31, {
        ...response,
        per_commune: { '3101': { ...response.per_commune['3101'], commune_id: 3102 } },
      }),
    ).toThrow()
  })

  it('rejects a missing or invalid express fee instead of silently importing it', () => {
    expect(() =>
      parseYalidineFeeResponse(31, {
        ...response,
        per_commune: { '3101': { ...response.per_commune['3101'], express_home: null } },
      }),
    ).toThrow()
  })
})

describe('delivery fee lookup', () => {
  const rates = [
    { communeId: 1301, communeName: 'Tlemcen', homeDzd: 500, deskDzd: 400 },
    { communeId: 1302, communeName: 'Beni Mester', homeDzd: 550, deskDzd: 450 },
  ]

  it('uses the selected delivery mode for the exact commune', () => {
    expect(lookupDeliveryFee(rates, '1301', 'home')).toBe(500)
    expect(lookupDeliveryFee(rates, '1301', 'office')).toBe(400)
  })

  it('returns no quote when the selected commune is not in the loaded rates', () => {
    expect(lookupDeliveryFee(rates, '1399', 'home')).toBeNull()
  })
})
