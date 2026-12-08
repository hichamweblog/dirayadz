import { createServerFn } from '@tanstack/react-start'
import { createNewCard, reviewCard, reviewRatingSchema, serializeCard } from './engine'

export const runFsrsWorkerSmokeTest = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reviewRatingSchema.parse(input))
  .handler(async ({ data }) => {
    const now = new Date()
    const initialCard = createNewCard(now)
    const scheduled = reviewCard(initialCard, data, now)

    return {
      runtime: 'cloudflare-workers',
      serverTimeUtc: now.toISOString(),
      rating: data,
      modelVersion: scheduled.modelVersion,
      card: serializeCard(scheduled.card),
    }
  })
