/**
 * سياسة الجلسة: الجلسة يُنشئها الخادم ويحدّد محتواها وترتيبها، والمُتعلّم لا
 * يختار «بنك أسئلة». هذه الوحدة منطق خالص يُختبَر بلا قاعدة بيانات.
 *
 * قواعد مُثبتة في PRD: سؤال واحد في كل مرة، لا إعادة ترتيب داخل جلسة جارية،
 * حجم افتراضي ١٠ عناصر (قرار مالك قابلة للتعديل من الإدارة).
 */
import type { GuidanceLevel } from './answering'
import type { LearningStage } from './coverage'

export type SessionMode = 'practice' | 'exam' | 'understanding'

export const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  practice: 'تدريب',
  exam: 'امتحان',
  understanding: 'فهم',
}

export const DEFAULT_SESSION_SIZE = 10
export const MIN_SESSION_SIZE = 3
export const MAX_SESSION_SIZE = 20
/** جلسة مهملة تُغلق تلقائياً حتى لا تتكدّس جلسات مفتوحة. */
export const SESSION_TTL_MINUTES = 90

export type SessionPolicy = {
  readonly size: number
  readonly ttlMinutes: number
  /** لا أكثر من هذا العدد من العناصر المتتالية من نفس التقسيم. */
  readonly maxConsecutiveFromSection: number
  /** لا أكثر من هذا العدد من العناصر المتتالية بنفس مستوى المرافقة. */
  readonly maxConsecutiveGuidance: number
  readonly defaultGuidance: GuidanceLevel
}

export const DEFAULT_SESSION_POLICY: SessionPolicy = {
  size: DEFAULT_SESSION_SIZE,
  ttlMinutes: SESSION_TTL_MINUTES,
  maxConsecutiveFromSection: 2,
  maxConsecutiveGuidance: 3,
  defaultGuidance: 'guided',
}

/** حجم الجلسة من قيمة الإدارة: قصّ إلى المدى وإن لم تكن رقماً صحيحاً. */
export function normalizeSessionSize(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(parsed)) return DEFAULT_SESSION_SIZE
  const rounded = Math.trunc(parsed)
  return Math.min(MAX_SESSION_SIZE, Math.max(MIN_SESSION_SIZE, rounded))
}

export type SessionCandidate = {
  readonly itemId: string
  readonly sectionId: string
  readonly stage: LearningStage
  readonly priority: number
  /** ترتيب العنصر في مصادره؛ يُستعمل للتحديد بلا عشوائية. */
  readonly position: number
  readonly answeredAt: string | null
}

export type SessionPlan = {
  readonly items: readonly SessionCandidate[]
  /** العناصر الصالحة التي بقيت خارج الجلسة (تُقدَّم في جلسة لاحقة). */
  readonly deferred: readonly SessionCandidate[]
  /** كم أُستبعد لأنها أُجيب عنها خلال آخر ٢٤ ساعة. */
  readonly skippedRecent: number
  readonly reason: 'ok' | 'no_candidates' | 'all_answered' | 'truncated'
}

/**
 * بناء ترتيب الجلسة:
 * 1) استبعاد ما أُجيب عنه في آخر ٢٤ ساعة (تكرار بلا معنى).
 * 2) ترتيب حتمي: priority ثم position ثم itemId.
 * 3) اختيار أفضل رأس عنصر بين التقسيمات في كل خطوة، مع سقف للتتابع من نفس
 *    التقسيم يُتجاوَز فقط حين لا يوجد تقسيم آخر فيه عناصر.
 * لا عشوائية: نفس المدخلات تعطي نفس الجلسة، والترتيب يُجمّد عند الإنشاء.
 */
export function buildSessionPlan(
  candidates: readonly SessionCandidate[],
  policy: Pick<SessionPolicy, 'size' | 'maxConsecutiveFromSection'>,
  now: string,
): SessionPlan {
  const nowMs = Date.parse(now)
  const fresh = candidates.filter((candidate) => {
    if (candidate.answeredAt === null) return true
    const answeredMs = Date.parse(candidate.answeredAt)
    return !Number.isFinite(answeredMs) || nowMs - answeredMs >= 24 * 60 * 60 * 1000
  })
  const skippedRecent = candidates.length - fresh.length

  if (candidates.length === 0) {
    return { items: [], deferred: [], skippedRecent: 0, reason: 'no_candidates' }
  }
  if (fresh.length === 0) {
    return { items: [], deferred: [], skippedRecent, reason: 'all_answered' }
  }

  const sorted = [...fresh].sort(compareCandidates)
  const bySection = new Map<string, SessionCandidate[]>()
  for (const candidate of sorted) {
    const bucket = bySection.get(candidate.sectionId)
    if (bucket) bucket.push(candidate)
    else bySection.set(candidate.sectionId, [candidate])
  }
  // طوابير لكل تقسيم، مرتّبة بأولوية أول عنصر فيها.
  const queues = [...bySection.values()].sort((a, b) => compareCandidates(a[0], b[0]))

  const items: SessionCandidate[] = []
  let lastSection: string | null = null
  let sameSectionRun = 0

  while (items.length < policy.size) {
    const picked = pickQueue(queues, lastSection, sameSectionRun, policy.maxConsecutiveFromSection)
    if (picked === -1) break
    const next = queues[picked].shift()
    if (next === undefined) break
    sameSectionRun = next.sectionId === lastSection ? sameSectionRun + 1 : 1
    lastSection = next.sectionId
    items.push(next)
  }

  const chosen = new Set(items.map((item) => item.itemId))
  const deferred = sorted.filter((candidate) => !chosen.has(candidate.itemId))

  return {
    items,
    deferred,
    skippedRecent,
    reason: deferred.length > 0 ? 'truncated' : 'ok',
  }
}

/**
 * اختيار الطابور التالي: أفضل رأس عنصر (أولوية ثم ترتيب) من التقسيمات المسموح
 * بها. إن كان التقسيم الأفضل قد بلغ سقف التتابع نأخذ التالي منه، وإن لم يوجد
 * بديل مسموح نكمل منه حتى لا تبقى الجلسة ناقصة.
 */
function pickQueue(
  queues: readonly (readonly SessionCandidate[])[],
  lastSection: string | null,
  sameSectionRun: number,
  maxConsecutiveFromSection: number,
): number {
  let allowed = -1
  let fallback = -1
  for (let index = 0; index < queues.length; index += 1) {
    const head = queues[index][0]
    if (head === undefined) continue
    const bestFallback = fallback === -1 ? undefined : queues[fallback][0]
    if (bestFallback === undefined || compareCandidates(head, bestFallback) < 0) fallback = index
    if (head.sectionId === lastSection && sameSectionRun >= maxConsecutiveFromSection) continue
    const bestAllowed = allowed === -1 ? undefined : queues[allowed][0]
    if (bestAllowed === undefined || compareCandidates(head, bestAllowed) < 0) allowed = index
  }
  return allowed === -1 ? fallback : allowed
}

function compareCandidates(a: SessionCandidate, b: SessionCandidate): number {
  if (a.priority !== b.priority) return a.priority - b.priority
  if (a.position !== b.position) return a.position - b.position
  return a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0
}

/** المؤشر التالي داخل الجلسة؛ null عند النهاية. */
export function nextCursor(cursor: number, total: number): number | null {
  const next = cursor + 1
  return next < total ? next : null
}

export function isSessionComplete(cursor: number, total: number): boolean {
  return total > 0 && cursor >= total - 1
}

export function isSessionExpired(updatedAt: string, now: string, ttlMinutes: number): boolean {
  const then = Date.parse(updatedAt)
  const current = Date.parse(now)
  if (!Number.isFinite(then) || !Number.isFinite(current)) return false
  return current - then > ttlMinutes * 60 * 1000
}

/**
 * سلّم المرافقة داخل الجلسة: يبدأ guided ثم يرتقي مع النجاح ولا ينخفض إلا بعد
 * إخفاقين متتاليين، حتى لا نهبط للمرافقة الكاملة عند أول خطأ.
 */
export function advanceGuidance(
  current: GuidanceLevel,
  outcome: 'correct' | 'partial' | 'incorrect',
  consecutiveIncorrect: number,
): GuidanceLevel {
  if (outcome === 'incorrect' && consecutiveIncorrect >= 2) return 'guided'
  if (outcome === 'correct') {
    if (current === 'guided') return 'semi_guided'
    if (current === 'semi_guided') return 'independent'
  }
  return current
}

/** مفتاح الجلسة النشطة: جلسة واحدة مفتوحة لكل (مستخدم، وحدة، نمط، مرحلة). */
export function sessionScopeKey(input: {
  readonly userId: string
  readonly unitId: string
  readonly mode: SessionMode
  readonly stage: LearningStage | null
}): string {
  return `${input.userId}|${input.unitId}|${input.mode}|${input.stage ?? 'any'}`
}
