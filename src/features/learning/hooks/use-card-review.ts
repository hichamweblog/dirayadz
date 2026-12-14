import { useMemo, useRef, useState } from 'react'
import { reviewFlashcardFn } from '#/features/learning/server/review.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import type { ReviewRating } from '#/lib/fsrs/engine'

export type ReviewCard = {
  id: string
  front: string
  back: string
  dueAt: string | null
  isNew: boolean
  unitTitle?: string
}

export function useCardReview(initialCards: ReviewCard[]) {
  const [cards, setCards] = useState(initialCards)
  const [revealed, setRevealed] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewedCount, setReviewedCount] = useState(0)
  const eventIds = useRef(new Map<string, string>())

  const current = cards[0] ?? null

  const eventIdFor = useMemo(
    () => (cardId: string) => {
      const existing = eventIds.current.get(cardId)
      if (existing) return existing
      const created = crypto.randomUUID()
      eventIds.current.set(cardId, created)
      return created
    },
    [],
  )

  async function reveal() {
    setRevealed(true)
    setFlipped(true)
  }

  function toggleFlip() {
    if (!revealed) setRevealed(true)
    setFlipped((prev) => !prev)
  }

  async function rate(rating: ReviewRating) {
    if (!current || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await reviewFlashcardFn({
        data: {
          cardId: current.id,
          rating,
          reviewEventId: eventIdFor(current.id),
        },
      })
      if (!result.ok) {
        setError(appErrorMessage(result.code as AppErrorCode))
        return
      }
      setCards((queue) => queue.slice(1))
      setReviewedCount((count) => count + 1)
      setRevealed(false)
      setFlipped(false)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setSubmitting(false)
    }
  }

  return {
    current,
    remaining: cards.length,
    reviewedCount,
    revealed,
    flipped,
    submitting,
    error,
    reveal,
    toggleFlip,
    rate,
  }
}
