import { describe, expect, it } from 'vitest'
import {
  canAccessUnit,
  isSubscriptionActive,
  practiceAccuracy,
  unitAccessReason,
} from './entitlement'

const now = new Date('2026-12-13T10:00:00Z')

describe('subscription state', () => {
  it('is active only before the season end', () => {
    expect(isSubscriptionActive('2027-06-30T20:59:59Z', now)).toBe(true)
    expect(isSubscriptionActive('2026-11-30T20:59:59Z', now)).toBe(false)
    expect(isSubscriptionActive(null, now)).toBe(false)
    expect(isSubscriptionActive('not-a-date', now)).toBe(false)
  })
})

describe('unit access', () => {
  const freeUnit = { isFree: true, isPublished: true, hasActiveSubscription: false }
  const paidUnit = { isFree: false, isPublished: true, hasActiveSubscription: false }

  it('lets any authenticated student read free units', () => {
    expect(canAccessUnit(freeUnit)).toBe(true)
    expect(unitAccessReason(freeUnit)).toBe('free')
  })

  it('locks paid units without a pass', () => {
    expect(canAccessUnit(paidUnit)).toBe(false)
    expect(unitAccessReason(paidUnit)).toBe('locked')
  })

  it('opens paid units with an active pass', () => {
    expect(canAccessUnit({ ...paidUnit, hasActiveSubscription: true })).toBe(true)
  })

  it('keeps unpublished units hidden even with a pass', () => {
    const draft = { isFree: true, isPublished: false, hasActiveSubscription: true }
    expect(canAccessUnit(draft)).toBe(false)
    expect(unitAccessReason(draft)).toBe('unpublished')
  })

  it('grants owners student access to all published and draft units', () => {
    const ownerPaid = { ...paidUnit, isOwner: true }
    const ownerDraft = {
      isFree: false,
      isPublished: false,
      hasActiveSubscription: false,
      isOwner: true,
    }
    expect(canAccessUnit(ownerPaid)).toBe(true)
    expect(unitAccessReason(ownerPaid)).toBe('owner')
    expect(canAccessUnit(ownerDraft)).toBe(true)
    expect(unitAccessReason(ownerDraft)).toBe('owner')
  })
})

describe('practice accuracy', () => {
  it('rounds to whole percentages and guards division by zero', () => {
    expect(practiceAccuracy(0, 0)).toBe(0)
    expect(practiceAccuracy(2, 3)).toBe(67)
    expect(practiceAccuracy(3, 3)).toBe(100)
  })
})
