import { describe, expect, it } from 'vite-plus/test'
import {
  buildReviewQueue,
  MAX_REVIEW_BATCH,
  NEW_CARDS_PER_DAY,
  remainingNewCardBudget,
} from './policy'

describe('fsrs review policy', () => {
  it('computes remaining daily new card budget without negative numbers', () => {
    expect(remainingNewCardBudget(0)).toBe(NEW_CARDS_PER_DAY)
    expect(remainingNewCardBudget(5)).toBe(NEW_CARDS_PER_DAY - 5)
    expect(remainingNewCardBudget(NEW_CARDS_PER_DAY + 4)).toBe(0)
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

  it('caps total queue size at MAX_REVIEW_BATCH', () => {
    const due = Array.from({ length: MAX_REVIEW_BATCH + 10 }, (_, i) => ({
      item: `due-${i}`,
      dueAt: `2027-01-01T00:00:${String(i).padStart(2, '0')}Z`,
    }))
    const queue = buildReviewQueue(due, ['new-1'], 0)
    expect(queue).toHaveLength(MAX_REVIEW_BATCH)
  })
})
