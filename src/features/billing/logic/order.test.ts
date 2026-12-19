import { describe, expect, it } from 'vite-plus/test'
import { ALGERIAN_WILAYAS } from '../data/algerian-administrative-divisions'
import { deliveryInputSchema, deliverySchema } from './delivery'
import {
  canCancelUnpaidOrder,
  createOrderSchema,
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

describe('administrative division catalog', () => {
  it('keeps the administrative reference data complete', () => {
    expect(ALGERIAN_WILAYAS).toHaveLength(69)
    expect(ALGERIAN_WILAYAS.reduce((count, wilaya) => count + wilaya.communes.length, 0)).toBe(1541)
  })
})

describe('delivery schema', () => {
  const base = {
    fullName: 'أحمد بن علي',
    phone: '0551234567',
    wilayaId: '13',
    communeId: '1301',
    deliveryType: 'home' as const,
    address: 'حي الزيتون',
  }

  it('converts selected Yalidine identifiers to numbers', () => {
    expect(deliverySchema.parse(base)).toMatchObject({ wilayaId: 13, communeId: 1301 })
  })

  it('accepts raw COD form data and normalizes its identifiers at the server boundary', () => {
    const order = createOrderSchema.parse({
      method: 'cod',
      acceptContract: true,
      planId: '00000000-0000-4000-8000-000000000001',
      priceDzd: 2000,
      delivery: deliveryInputSchema.parse(base),
    })

    expect(order.delivery).toMatchObject({ wilayaId: 13, communeId: 1301 })
  })

  it('rejects wilayas outside the Yalidine 58-wilaya catalogue', () => {
    expect(deliverySchema.safeParse({ ...base, wilayaId: '69' }).success).toBe(false)
  })

  it('rejects non-numeric commune identifiers', () => {
    expect(deliverySchema.safeParse({ ...base, communeId: 'تلمسان' }).success).toBe(false)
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
