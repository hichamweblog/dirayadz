import { describe, expect, it } from 'vitest'
import { deliverySchema, generateOrderReference, ORDER_STATUS_LABELS, orderTotal } from './order'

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

  it('rejects a non-Algerian phone number', () => {
    expect(deliverySchema.safeParse({ ...base, phone: '12345' }).success).toBe(false)
  })

  it('keeps the address optional in the shared schema', () => {
    const { address: _address, ...withoutAddress } = base
    expect(deliverySchema.safeParse(withoutAddress).success).toBe(true)
    expect(deliverySchema.parse(withoutAddress).address).toBe('')
  })

  it('rejects an unknown delivery type', () => {
    expect(deliverySchema.safeParse({ ...base, deliveryType: 'drone' }).success).toBe(false)
  })
})
