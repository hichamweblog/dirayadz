/**
 * Spaced-repetition daily batch policy. Supports server-managed defaults
 * (`app_settings` / constants) overridden safely within bounds (`3..50` new,
 * `10..120` max cards/day) by a student's saved preference on `profiles`.
 */
export const NEW_CARDS_PER_DAY = 12
export const MAX_REVIEW_BATCH = 40
export const MIN_DAILY_NEW_CARDS = 3
export const MAX_DAILY_NEW_CARDS = 50
export const MIN_DAILY_MAX_CARDS = 10
export const MAX_DAILY_MAX_CARDS = 120

export type ReviewPresetKey = 'light' | 'balanced' | 'intensive'

export const REVIEW_PRESETS: Record<
  ReviewPresetKey,
  { label: string; dailyNew: number; dailyMax: number; hint: string }
> = {
  light: {
    label: 'مراجعة خفيفة',
    dailyNew: 5,
    dailyMax: 20,
    hint: '5 بطاقات جديدة · حد أقصى 20 بطاقة يوميًا',
  },
  balanced: {
    label: 'وتيرة متوازنة (مستحسن)',
    dailyNew: 12,
    dailyMax: 40,
    hint: '12 بطاقة جديدة · حد أقصى 40 بطاقة يوميًا',
  },
  intensive: {
    label: 'تحضير مكثف للبكالوريا',
    dailyNew: 20,
    dailyMax: 60,
    hint: '20 بطاقة جديدة · حد أقصى 60 بطاقة يوميًا',
  },
}

function clampInt(value: number | null | undefined, fallback: number, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(Math.max(Math.trunc(value), min), max)
}

export function normalizeReviewLimits(
  input?: { dailyNew?: number | null; dailyMax?: number | null },
  defaultNewLimit = NEW_CARDS_PER_DAY,
): { dailyNew: number; dailyMax: number } {
  const safeDefaultNew = clampInt(
    defaultNewLimit,
    NEW_CARDS_PER_DAY,
    MIN_DAILY_NEW_CARDS,
    MAX_DAILY_NEW_CARDS,
  )
  const dailyNew = clampInt(
    input?.dailyNew,
    safeDefaultNew,
    MIN_DAILY_NEW_CARDS,
    MAX_DAILY_NEW_CARDS,
  )
  const rawMax = clampInt(
    input?.dailyMax,
    MAX_REVIEW_BATCH,
    MIN_DAILY_MAX_CARDS,
    MAX_DAILY_MAX_CARDS,
  )
  return {
    dailyNew,
    dailyMax: Math.max(rawMax, dailyNew),
  }
}

export function remainingNewCardBudget(
  introducedToday: number,
  dailyNewLimit = NEW_CARDS_PER_DAY,
): number {
  const safeLimit = clampInt(dailyNewLimit, NEW_CARDS_PER_DAY, 0, MAX_DAILY_NEW_CARDS)
  return Math.max(0, safeLimit - Math.max(0, introducedToday))
}

export type QueueCandidate<T> = { item: T; dueAt: string | null }

/**
 * Due cards come first (oldest due first); new cards fill the remaining budget
 * up to the session cap.
 */
export function buildReviewQueue<T>(
  due: QueueCandidate<T>[],
  fresh: T[],
  introducedToday: number,
  options?: { dailyNewLimit?: number; maxCards?: number },
): T[] {
  const { dailyNew, dailyMax } = normalizeReviewLimits({
    dailyNew: options?.dailyNewLimit,
    dailyMax: options?.maxCards,
  })
  const sortedDue = [...due]
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))
    .slice(0, dailyMax)
    .map((entry) => entry.item)

  const budget = remainingNewCardBudget(introducedToday, dailyNew)
  const room = Math.max(0, dailyMax - sortedDue.length)
  return [...sortedDue, ...fresh.slice(0, Math.min(budget, room))]
}

export function extractConfiguredNewCardLimit(value: unknown): number {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const configured = (value as Record<string, unknown>).new_card_per_day
    if (typeof configured === 'number' && Number.isFinite(configured)) {
      return Math.min(Math.max(Math.trunc(configured), 1), 100)
    }
  }
  return NEW_CARDS_PER_DAY
}

export async function safeReadDailyNewLimit(
  readSetting: () => PromiseLike<{
    data: { value: unknown } | null
    error: { message: string } | null
  }>,
): Promise<number> {
  try {
    const { data, error } = await readSetting()
    if (error) {
      console.error('[review] readNewCardLimit failed, using default:', error.message)
      return NEW_CARDS_PER_DAY
    }
    return extractConfiguredNewCardLimit(data?.value)
  } catch (error) {
    console.error(
      '[review] readNewCardLimit threw, using default:',
      error instanceof Error ? error.message : String(error),
    )
    return NEW_CARDS_PER_DAY
  }
}
