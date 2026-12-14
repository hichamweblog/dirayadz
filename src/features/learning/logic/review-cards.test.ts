import { describe, expect, it } from 'vite-plus/test'
import { collectAllPages } from './review-cards'

describe('collectAllPages', () => {
  it('returns every card across multiple pages', async () => {
    const cards = Array.from({ length: 27 }, (_, index) => `card-${index + 1}`)

    const result = await collectAllPages(
      async (offset, pageSize) => cards.slice(offset, offset + pageSize),
      10,
    )

    expect(result).toEqual(cards)
  })

  it('returns an empty list when there are no cards', async () => {
    const result = await collectAllPages(async () => [], 10)

    expect(result).toEqual([])
  })
})
