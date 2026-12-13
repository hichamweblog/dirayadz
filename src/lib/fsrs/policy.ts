/**
 * Server-side review policy. Students never choose a numeric daily target;
 * the system decides how many new cards to introduce each day, bounded by the
 * backlog of due cards.
 */
export const NEW_CARDS_PER_DAY = 12
export const MAX_REVIEW_BATCH = 40

export function remainingNewCardBudget(introducedToday: number): number {
  return Math.max(0, NEW_CARDS_PER_DAY - Math.max(0, introducedToday))
}

export type QueueCandidate<T> = { item: T; dueAt: string | null }

/**
 * Due cards come first (oldest due first); new cards fill the remaining budget.
 */
export function buildReviewQueue<T>(
  due: QueueCandidate<T>[],
  fresh: T[],
  introducedToday: number,
): T[] {
  const sortedDue = [...due]
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))
    .slice(0, MAX_REVIEW_BATCH)
    .map((entry) => entry.item)

  const budget = remainingNewCardBudget(introducedToday)
  const room = Math.max(0, MAX_REVIEW_BATCH - sortedDue.length)
  return [...sortedDue, ...fresh.slice(0, Math.min(budget, room))]
}
