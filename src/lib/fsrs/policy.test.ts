import { describe, expect, it, vi } from 'vite-plus/test'
import {
  buildReviewQueue,
  MAX_DAILY_MAX_CARDS,
  MAX_REVIEW_BATCH,
  MIN_DAILY_NEW_CARDS,
  NEW_CARDS_PER_DAY,
  normalizeReviewLimits,
  remainingNewCardBudget,
  safeReadDailyNewLimit,
} from './policy'

describe('fsrs review policy', () => {
  it('computes remaining daily new card budget without negative numbers', () => {
    expect(remainingNewCardBudget(0)).toBe(NEW_CARDS_PER_DAY)
    expect(remainingNewCardBudget(5)).toBe(NEW_CARDS_PER_DAY - 5)
    expect(remainingNewCardBudget(NEW_CARDS_PER_DAY + 4)).toBe(0)
    expect(remainingNewCardBudget(4, 20)).toBe(16)
  })

  it('orders oldest due cards first and fills remaining budget with new cards', () => {
    const due = [
      { item: 'due-late', dueAt: '2027-01-02T10:00:00Z' },
      { item: 'due-early', dueAt: '2027-01-01T10:00:00Z' },
    ]
    const fresh = Array.from({ length: 20 }, (_, i) => `new-${i + 1}`)

    const queue = buildReviewQueue(due, fresh, 10)
    expect(queue.slice(0, 2)).toEqual(['due-early', 'due-late'])
    expect(queue).toHaveLength(2 + (NEW_CARDS_PER_DAY - 10))
  })

  it('caps total queue size at default MAX_REVIEW_BATCH or custom user limits', () => {
    const due = Array.from({ length: MAX_REVIEW_BATCH + 30 }, (_, i) => ({
      item: `due-${i}`,
      dueAt: `2027-01-01T00:00:${String(i % 60).padStart(2, '0')}Z`,
    }))
    const queueDefault = buildReviewQueue(due, ['new-1'], 0)
    expect(queueDefault).toHaveLength(MAX_REVIEW_BATCH)

    const queueCustom = buildReviewQueue(due, ['new-1'], 0, {
      dailyNewLimit: 20,
      maxCards: 60,
    })
    expect(queueCustom).toHaveLength(60)
  })

  it('clamps student review settings cleanly within safe FSRS bounds', () => {
    expect(normalizeReviewLimits({ dailyNew: 1, dailyMax: 5 })).toEqual({
      dailyNew: MIN_DAILY_NEW_CARDS,
      dailyMax: 10,
    })
    expect(normalizeReviewLimits({ dailyNew: 45, dailyMax: 20 })).toEqual({
      dailyNew: 45,
      dailyMax: 45,
    })
    expect(normalizeReviewLimits({ dailyNew: 25, dailyMax: 500 })).toEqual({
      dailyNew: 25,
      dailyMax: MAX_DAILY_MAX_CARDS,
    })
  })

  it('safely falls back to NEW_CARDS_PER_DAY when app_settings lookup fails or throws', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await expect(
        safeReadDailyNewLimit(async () => ({
          data: { value: { new_card_per_day: 18 } },
          error: null,
        })),
      ).resolves.toBe(18)

      await expect(
        safeReadDailyNewLimit(async () => ({
          data: null,
          error: { message: 'Invalid API key' },
        })),
      ).resolves.toBe(NEW_CARDS_PER_DAY)

      await expect(
        safeReadDailyNewLimit(async () => {
          throw new TypeError('Invalid header value')
        }),
      ).resolves.toBe(NEW_CARDS_PER_DAY)
    } finally {
      errSpy.mockRestore()
    }
  })
})
