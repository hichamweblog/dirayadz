export type UnitAccessInput = {
  isFree: boolean
  isPublished: boolean
  hasActiveSubscription: boolean
  isOwner?: boolean
}

export function isSubscriptionActive(
  endsAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!endsAt) return false
  const end = new Date(endsAt)
  if (Number.isNaN(end.getTime())) return false
  return end.getTime() > now.getTime()
}

export function canAccessUnit(input: UnitAccessInput): boolean {
  if (input.isOwner) return true
  if (!input.isPublished) return false
  if (input.isFree) return true
  return input.hasActiveSubscription
}

export type AccessReason = 'free' | 'subscribed' | 'owner' | 'locked' | 'unpublished'

export function unitAccessReason(input: UnitAccessInput): AccessReason {
  if (input.isOwner) return 'owner'
  if (!input.isPublished) return 'unpublished'
  if (input.isFree) return 'free'
  return input.hasActiveSubscription ? 'subscribed' : 'locked'
}

export const FREE_UNIT_COUNT = 2

/** Practice accuracy is reported separately from reading completion (never "mastery"). */
export function practiceAccuracy(correct: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((correct / total) * 100)
}
