import { describe, expect, it } from 'vite-plus/test'
import {
  advanceGuidance,
  buildSessionPlan,
  DEFAULT_SESSION_POLICY,
  DEFAULT_SESSION_SIZE,
  isSessionComplete,
  isSessionExpired,
  nextCursor,
  normalizeSessionSize,
  type SessionCandidate,
  sessionScopeKey,
} from './session-policy'

const NOW = '2026-12-15T10:00:00.000Z'

function candidate(overrides: Partial<SessionCandidate> = {}): SessionCandidate {
  return {
    itemId: 'i1',
    sectionId: 's1',
    stage: 'answer',
    priority: 0,
    position: 0,
    answeredAt: null,
    ...overrides,
  }
}

function candidates(count: number, sectionId: string, prefix = 'i'): SessionCandidate[] {
  return Array.from({ length: count }, (_unused, index) =>
    candidate({ itemId: `${prefix}${index}`, sectionId, position: index }),
  )
}

describe('normalizeSessionSize', () => {
  it('falls back to the product default for garbage input', () => {
    expect(normalizeSessionSize(undefined)).toBe(DEFAULT_SESSION_SIZE)
    expect(normalizeSessionSize('abc')).toBe(DEFAULT_SESSION_SIZE)
    expect(normalizeSessionSize(null)).toBe(DEFAULT_SESSION_SIZE)
  })

  it('clamps to the supported range and truncates fractions', () => {
    expect(normalizeSessionSize(1)).toBe(3)
    expect(normalizeSessionSize(99)).toBe(20)
    expect(normalizeSessionSize(7.9)).toBe(7)
    expect(normalizeSessionSize(Number.NaN)).toBe(DEFAULT_SESSION_SIZE)
  })
})

describe('buildSessionPlan', () => {
  const policy = { size: DEFAULT_SESSION_SIZE, maxConsecutiveFromSection: 2 }

  it('is deterministic and alternates between equally ranked sections', () => {
    const plan = buildSessionPlan(
      [...candidates(6, 's1', 'a'), ...candidates(6, 's2', 'b')],
      policy,
      NOW,
    )
    expect(plan.items).toHaveLength(10)
    expect(plan.reason).toBe('truncated')
    expect(plan.items.map((item) => item.itemId)).toEqual([
      'a0',
      'b0',
      'a1',
      'b1',
      'a2',
      'b2',
      'a3',
      'b3',
      'a4',
      'b4',
    ])
    expect(
      buildSessionPlan([...candidates(6, 's1', 'a'), ...candidates(6, 's2', 'b')], policy, NOW),
    ).toEqual(plan)
  })

  it('respects the consecutive cap while other sections still have stock', () => {
    const plan = buildSessionPlan(
      [...candidates(9, 's1', 'a'), ...candidates(2, 's2', 'b')],
      policy,
      NOW,
    )
    expect(plan.items.slice(0, 4).map((item) => item.sectionId)).toEqual(['s1', 's2', 's1', 's2'])
    expect(plan.items.filter((item) => item.sectionId === 's2')).toHaveLength(2)
    // بعد نفاذ s2 لا بديل: نكمل من s1 بدل ترك الجلسة ناقصة.
    expect(plan.items).toHaveLength(10)
    expect(plan.deferred).toHaveLength(1)
  })

  it('still fills a session from a single section instead of stopping at the cap', () => {
    const plan = buildSessionPlan(candidates(12, 's1'), policy, NOW)
    expect(plan.items).toHaveLength(10)
    expect(plan.deferred).toHaveLength(2)
  })

  it('respects priority so weak stages are served first', () => {
    const plan = buildSessionPlan(
      [
        candidate({ itemId: 'weak', sectionId: 's1', priority: 0, position: 5 }),
        candidate({ itemId: 'strong', sectionId: 's1', priority: 9, position: 0 }),
      ],
      policy,
      NOW,
    )
    expect(plan.items.map((item) => item.itemId)).toEqual(['weak', 'strong'])
    expect(plan.reason).toBe('ok')
  })

  it('skips items answered in the last 24 hours and reports the count', () => {
    const plan = buildSessionPlan(
      [
        candidate({ itemId: 'fresh', answeredAt: '2026-12-15T09:00:00.000Z' }),
        candidate({ itemId: 'old', answeredAt: '2026-12-13T09:00:00.000Z' }),
      ],
      policy,
      NOW,
    )
    expect(plan.items.map((item) => item.itemId)).toEqual(['old'])
    expect(plan.deferred).toHaveLength(0)
    expect(plan.skippedRecent).toBe(1)
  })

  it('reports empty sessions distinctly', () => {
    expect(buildSessionPlan([], policy, NOW)).toEqual({
      items: [],
      deferred: [],
      skippedRecent: 0,
      reason: 'no_candidates',
    })
    expect(buildSessionPlan([candidate({ answeredAt: NOW })], policy, NOW)).toEqual({
      items: [],
      deferred: [],
      skippedRecent: 1,
      reason: 'all_answered',
    })
  })
})

describe('session progress helpers', () => {
  it('advances the cursor only inside the session', () => {
    expect(nextCursor(0, 10)).toBe(1)
    expect(nextCursor(8, 10)).toBe(9)
    expect(nextCursor(9, 10)).toBeNull()
    expect(isSessionComplete(9, 10)).toBe(true)
    expect(isSessionComplete(3, 10)).toBe(false)
    expect(isSessionComplete(0, 0)).toBe(false)
  })

  it('expires stale sessions using the policy window', () => {
    expect(isSessionExpired('2026-12-15T08:00:00.000Z', NOW, 90)).toBe(true)
    expect(isSessionExpired('2026-12-15T09:30:00.000Z', NOW, 90)).toBe(false)
    expect(isSessionExpired('not-a-date', NOW, 90)).toBe(false)
  })

  it('rises through guidance levels on success and drops only after two failures', () => {
    expect(advanceGuidance('guided', 'correct', 0)).toBe('semi_guided')
    expect(advanceGuidance('semi_guided', 'correct', 0)).toBe('independent')
    expect(advanceGuidance('independent', 'correct', 0)).toBe('independent')
    expect(advanceGuidance('independent', 'incorrect', 1)).toBe('independent')
    expect(advanceGuidance('independent', 'incorrect', 2)).toBe('guided')
    expect(advanceGuidance('semi_guided', 'partial', 0)).toBe('semi_guided')
    expect(DEFAULT_SESSION_POLICY.defaultGuidance).toBe('guided')
  })

  it('scopes one active session per user, unit, mode and stage', () => {
    expect(
      sessionScopeKey({ userId: 'u1', unitId: 'u01', mode: 'practice', stage: 'answer' }),
    ).toBe('u1|u01|practice|answer')
    expect(sessionScopeKey({ userId: 'u1', unitId: 'u01', mode: 'exam', stage: null })).toBe(
      'u1|u01|exam|any',
    )
  })
})
