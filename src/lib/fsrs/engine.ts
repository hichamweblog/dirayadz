import { type Card, createEmptyCard, fsrs, type Grade, generatorParameters, Rating } from 'ts-fsrs'
import { z } from 'zod'

export const FSRS_MODEL_VERSION = 'ts-fsrs-default-v1'

export const reviewRatingSchema = z.enum(['again', 'hard', 'good', 'easy'])
export type ReviewRating = z.infer<typeof reviewRatingSchema>

export type SerializedCard = Omit<Card, 'due' | 'last_review'> & {
  due: string
  last_review?: string
}

const RATING_MAP: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
  }),
)

export function createNewCard(now: Date): Card {
  return createEmptyCard(now)
}

export function serializeCard(card: Card): SerializedCard {
  const { due, last_review, ...rest } = card
  return {
    ...rest,
    due: due.toISOString(),
    ...(last_review ? { last_review: last_review.toISOString() } : {}),
  }
}

export function deserializeCard(raw: SerializedCard): Card {
  const { due, last_review, ...rest } = raw
  return {
    ...rest,
    due: new Date(due),
    ...(last_review ? { last_review: new Date(last_review) } : {}),
  }
}

export function reviewCard(card: Card, rating: ReviewRating, now: Date) {
  const parsedRating = reviewRatingSchema.parse(rating)
  const record = scheduler.repeat(card, now)[RATING_MAP[parsedRating]]

  return {
    modelVersion: FSRS_MODEL_VERSION,
    card: record.card,
    log: record.log,
  }
}
