import { describe, expect, it } from 'vite-plus/test'
import {
  type AbilitySignals,
  abilityFromRaw,
  assessAbility,
  assessMastery,
  MASTERY_MIN_STABILITY_DAYS,
  toAbilitySignals,
} from './ability'

const NOW = '2026-12-15T10:00:00.000Z'

function signals(overrides: Partial<AbilitySignals> = {}): AbilitySignals {
  return {
    reading: { finished: true, opened: true },
    understanding: { correctCount: 2, attemptCount: 2 },
    memorization: { reviewedCardCount: 4, totalCardCount: 4, stableCardCount: 1 },
    recall: { reviewCount: 6, maxStabilityDays: 25, lastLapseAt: null },
    answering: {
      correctCount: 3,
      independentCorrectCount: 1,
      attemptCount: 4,
      hasFailureAfterLastSuccess: false,
      revealedWithoutAttempt: false,
    },
    ...overrides,
  }
}

describe('assessMastery', () => {
  it('requires an independent precise answer before claiming mastery', () => {
    const verdict = assessMastery({
      sectionCompleted: true,
      signals: signals({
        answering: {
          correctCount: 3,
          independentCorrectCount: 0,
          attemptCount: 3,
          hasFailureAfterLastSuccess: false,
          revealedWithoutAttempt: false,
        },
      }),
      now: NOW,
    })
    expect(verdict.achievedAt).toBeNull()
    expect(verdict.blockers.join(' ')).toContain('حدك')
  })

  it('requires a card whose stability reached the long-term threshold', () => {
    const verdict = assessMastery({
      sectionCompleted: true,
      signals: signals({
        memorization: { reviewedCardCount: 4, totalCardCount: 4, stableCardCount: 0 },
      }),
      now: NOW,
    })
    expect(verdict.achievedAt).toBeNull()
    expect(verdict.blockers.join(' ')).toContain(String(MASTERY_MIN_STABILITY_DAYS))
  })

  it('blocks mastery when a failure is more recent than the last independent success', () => {
    const verdict = assessMastery({
      sectionCompleted: true,
      signals: signals({
        answering: {
          correctCount: 3,
          independentCorrectCount: 2,
          attemptCount: 5,
          hasFailureAfterLastSuccess: true,
          revealedWithoutAttempt: false,
        },
      }),
      now: NOW,
    })
    expect(verdict.achievedAt).toBeNull()
  })

  it('returns the supplied now when every condition holds', () => {
    expect(assessMastery({ sectionCompleted: true, signals: signals(), now: NOW }).achievedAt).toBe(
      NOW,
    )
  })
})

describe('assessAbility', () => {
  it('keeps the six dimensions separate instead of averaging them', () => {
    const profile = assessAbility({ signals: signals(), sectionCompleted: true, now: NOW })
    expect(Object.keys(profile.dimensions)).toHaveLength(6)
    expect(profile.dimensions.reading.status).toBe('solid')
    expect(profile.dimensions.recall.status).toBe('solid')
    expect(profile.dimensions.mastery.status).toBe('solid')
  })

  it('reports not_started for untouched dimensions and names one next action', () => {
    const profile = assessAbility({
      signals: signals({
        reading: { finished: false, opened: false },
        understanding: { correctCount: 0, attemptCount: 0 },
        memorization: { reviewedCardCount: 0, totalCardCount: 0, stableCardCount: 0 },
        recall: { reviewCount: 0, maxStabilityDays: 0, lastLapseAt: null },
        answering: {
          correctCount: 0,
          independentCorrectCount: 0,
          attemptCount: 0,
          hasFailureAfterLastSuccess: false,
          revealedWithoutAttempt: false,
        },
      }),
      sectionCompleted: false,
      now: NOW,
    })
    expect(profile.dimensions.reading.status).toBe('not_started')
    expect(profile.dimensions.reading.nextAction).toContain('الدرس')
    expect(profile.dimensions.memorization.evidence).toContain('لا بطاقات')
    expect(profile.dimensions.mastery.status).toBe('developing')
    expect(profile.mastery.blockers.length).toBeGreaterThan(1)
  })

  it('never fabricates a mastery percentage when content is missing', () => {
    const profile = assessAbility({ signals: signals(), sectionCompleted: false, now: NOW })
    expect(profile.mastery.achievedAt).toBeNull()
    expect(profile.dimensions.mastery.evidence).toContain('الإتقان يحتاج')
  })
})

describe('toAbilitySignals / abilityFromRaw', () => {
  const raw = {
    lessonOpened: true,
    lessonFinished: false,
    understandingCorrect: 0,
    understandingAttempts: 0,
    reviewedCards: 0,
    totalCards: 4,
    stableCards: 0,
    fsrsReviews: 0,
    maxStabilityDays: 0,
    lastLapseAt: null,
    answeredCorrect: 0,
    answeredAttempts: 0,
    independentCorrect: 0,
    failedAfterSuccess: false,
    revealedWithoutAttempt: false,
  } as const

  it('يُكيّف كل حقل إلى مجموعته دون اختلاق إشارات', () => {
    const s = toAbilitySignals({ ...raw })
    expect(s.reading).toEqual({ finished: false, opened: true })
    expect(s.memorization).toEqual({ reviewedCardCount: 0, totalCardCount: 4, stableCardCount: 0 })
    expect(s.recall).toEqual({ reviewCount: 0, maxStabilityDays: 0, lastLapseAt: null })
    expect(s.answering.independentCorrectCount).toBe(0)
    expect(s.answering.revealedWithoutAttempt).toBe(false)
  })

  it('لا يُعلن الإتقان بغير إجابة مستقلة وبطاقات مستقرة', () => {
    const profile = abilityFromRaw({ ...raw }, { sectionCompleted: true, now: NOW })
    expect(profile.mastery.achievedAt).toBeNull()
    expect(profile.mastery.blockers.length).toBeGreaterThan(0)
    expect(profile.dimensions.mastery.nextAction).toBeTruthy()
  })

  it('يُعلن الإتقان عند اكتمال الشروط الخمسة', () => {
    const profile = abilityFromRaw(
      {
        ...raw,
        lessonFinished: true,
        understandingCorrect: 2,
        understandingAttempts: 2,
        reviewedCards: 4,
        stableCards: 2,
        fsrsReviews: 9,
        maxStabilityDays: 40,
        answeredCorrect: 3,
        answeredAttempts: 3,
        independentCorrect: 1,
      },
      { sectionCompleted: true, now: NOW },
    )
    expect(profile.mastery.achievedAt).toBe(NOW)
    expect(profile.dimensions.answering.status).toBe('solid')
    expect(profile.dimensions.recall.status).toBe('solid')
  })
})
