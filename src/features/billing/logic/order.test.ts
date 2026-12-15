import { describe, expect, it } from 'vite-plus/test'
import { ALGERIAN_WILAYAS } from '../data/algerian-administrative-divisions'
import { deliverySchema } from './delivery'
import {
  canCancelUnpaidOrder,
  generateOrderReference,
  ORDER_STATUS_LABELS,
  orderTotal,
} from './order'

describe('order pricing', () => {
  it('adds the delivery fee to the plan price', () => {
    expect(orderTotal(2000, 0)).toBe(2000)
    expect(orderTotal(2000, 600)).toBe(2600)
  })

  it('never returns a negative total', () => {
    expect(orderTotal(-100, 0)).toBe(0)
  })

  it('formats references as DR-XXXXXXXX', () => {
    const reference = generateOrderReference('0190a1b2-c3d4-e5f6-7890-abcdef123456')
    expect(reference).toMatch(/^DR-[0-9A-Z]{8}$/)
  })

  it('labels every order status in Arabic', () => {
    expect(ORDER_STATUS_LABELS.pending_review).toBeTruthy()
    expect(ORDER_STATUS_LABELS.approved).toBeTruthy()
  })
})

describe('delivery schema', () => {
  it('includes all 69 wilayas and 1,541 communes', () => {
    expect(ALGERIAN_WILAYAS).toHaveLength(69)
    expect(ALGERIAN_WILAYAS.reduce((count, wilaya) => count + wilaya.communes.length, 0)).toBe(1541)
  })

  it('accepts every listed commune only under its owning wilaya', () => {
    const invalidLocations = ALGERIAN_WILAYAS.flatMap((wilaya) =>
      wilaya.communes
        .filter(
          (commune) =>
            !deliverySchema.safeParse({
              fullName: 'أحمد بن علي',
              phone: '0551234567',
              wilaya: wilaya.name,
              commune,
              deliveryType: 'home',
              address: 'حي النور',
            }).success,
        )
        .map((commune) => `${wilaya.name}/${commune}`),
    )

    expect(invalidLocations).toEqual([])
  })

  const base = {
    fullName: 'أحمد بن علي',
    phone: '0551234567',
    wilaya: 'تلمسان',
    commune: 'تلمسان',
    deliveryType: 'home' as const,
    address: 'حي الزيتون',
  }

  it('accepts a valid home delivery', () => {
    expect(deliverySchema.safeParse(base).success).toBe(true)
  })

  it('rejects a commune that does not belong to the selected wilaya', () => {
    expect(deliverySchema.safeParse({ ...base, commune: 'وهران' }).success).toBe(false)
  })

  it('rejects a wilaya that is not part of Algeria', () => {
    expect(deliverySchema.safeParse({ ...base, wilaya: 'ولاية غير موجودة' }).success).toBe(false)
  })

  describe('unpaid order cancellation', () => {
    it('only allows cancelling an awaiting-payment order before a receipt exists', () => {
      expect(canCancelUnpaidOrder('awaiting_payment', false)).toBe(true)
      expect(canCancelUnpaidOrder('awaiting_payment', true)).toBe(false)
      expect(canCancelUnpaidOrder('pending_review', false)).toBe(false)
      expect(canCancelUnpaidOrder('cancelled', false)).toBe(false)
    })
  })

  it('rejects a non-Algerian phone number', () => {
    expect(deliverySchema.safeParse({ ...base, phone: '12345' }).success).toBe(false)
  })

  it('requires an address only for home delivery', () => {
    const { address: _address, ...withoutAddress } = base
    expect(deliverySchema.safeParse(withoutAddress).success).toBe(false)
    expect(deliverySchema.parse({ ...withoutAddress, deliveryType: 'office' }).address).toBe('')
  })

  it('rejects an unknown delivery type', () => {
    expect(deliverySchema.safeParse({ ...base, deliveryType: 'drone' }).success).toBe(false)
  })
})
