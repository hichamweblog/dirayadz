import { expect, it } from 'vite-plus/test'
import { canEnroll, orderStep, returnDestination } from './checkout'

it('never sells without an open priced season and observes midnight in Algeria', () => {
  const season = { enrollmentOpen: true, endsOn: '2027-06-30' }
  const now = new Date('2027-06-30T22:59:59Z')
  expect(canEnroll(season, 2000, now)).toBe(true)
  expect(canEnroll(season, 2000, new Date('2027-06-30T23:00:00Z'))).toBe(false)
  expect(canEnroll(season, null, now)).toBe(false)
  expect(canEnroll(null, 2000, now)).toBe(false)
  expect(canEnroll({ ...season, enrollmentOpen: false }, 2000, now)).toBe(false)
})
it('retains checkout through device selection and expires stale intent', () => {
  expect(returnDestination('1000', true, 2000)).toBe('/account/devices')
  expect(returnDestination('1000', false, 2000)).toBe('/account/subscription')
  expect(returnDestination('1000', false, 3600000)).toBe('/today')
  expect(returnDestination('https://example.org', false, 2000)).toBe('/today')
})
it('distinguishes proof, verification, activation, gifting and delivery', () => {
  const order = { payment_method: 'ccp', status: 'approved', voucherStatus: 'active' }
  expect(orderStep(order)).toBe('activate')
  expect(orderStep({ ...order, voucherStatus: null })).toBe('verify')
  expect(orderStep({ ...order, voucherStatus: 'redeemed' })).toBe('redeemed')
  expect(orderStep({ ...order, payment_method: 'cod' })).toBe('card')
  expect(
    orderStep({
      ...order,
      payment_method: 'cod',
      voucherStatus: null,
      shipmentStatus: 'delivered',
    }),
  ).toBe('card')
  expect(
    orderStep({
      ...order,
      payment_method: 'cod',
      status: 'awaiting_payment',
      voucherStatus: 'reserved',
    }),
  ).toBe('delivery')
  expect(orderStep({ ...order, status: 'pending_review', voucherStatus: null })).toBe('review')
  expect(orderStep({ ...order, status: 'rejected', voucherStatus: null })).toBe('correct')
})
