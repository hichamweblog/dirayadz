import { describe, expect, it } from 'vite-plus/test'
import {
  createNewCard,
  deserializeCard,
  FSRS_MODEL_VERSION,
  reviewCard,
  type SerializedCard,
  serializeCard,
} from './engine'

describe('FSRS engine compatibility', () => {
  it('creates an empty card and schedules the first Good review', () => {
    const now = new Date('2026-12-08T10:00:00.000Z')
    const card = createNewCard(now)
    const result = reviewCard(card, 'good', now)

    expect(result.modelVersion).toBe(FSRS_MODEL_VERSION)
    expect(result.card.reps).toBe(1)
    expect(result.card.due.getTime()).toBeGreaterThan(now.getTime())
  })

  it('survives a JSON serialize/deserialize round-trip and schedules a second review', () => {
    const t1 = new Date('2026-12-08T10:00:00.000Z')
    const first = reviewCard(createNewCard(t1), 'good', t1)

    const persisted = JSON.parse(JSON.stringify(serializeCard(first.card))) as SerializedCard
    const restored = deserializeCard(persisted)

    expect(restored.due).toBeInstanceOf(Date)
    expect(restored.due.toISOString()).toBe(first.card.due.toISOString())

    const t2 = new Date(restored.due.getTime())
    const second = reviewCard(restored, 'again', t2)

    expect(second.card.reps).toBe(2)
    expect(second.card.due.getTime()).toBeGreaterThan(t2.getTime())
  })

  it('produces identical scheduling for identical inputs', () => {
    const now = new Date('2026-12-08T10:00:00.000Z')
    const a = reviewCard(createNewCard(now), 'hard', now)
    const b = reviewCard(createNewCard(now), 'hard', now)

    expect(a.card.due.toISOString()).toBe(b.card.due.toISOString())
    expect(a.card.stability).toBe(b.card.stability)
  })
})
