export type PillarId = 'lesson' | 'review' | 'practice' | 'exam'

export type UnitPillarInput = {
  readonly sectionsTotal: number
  readonly sectionsCompleted: number
  readonly readingDone: boolean
  readonly flashcardsTotal: number
  readonly flashcardsReviewed: number
  readonly flashcardsDue: number
  readonly practiceTotal: number
  readonly practiceAttemptedUnique: number
  readonly practiceCorrectUnique: number
  readonly examTotal: number
  readonly examAttemptedUnique: number
  readonly examPreciseUnique: number
  readonly lastReviewVisited?: boolean
}

export type PillarStatus = {
  readonly id: PillarId
  readonly completed: boolean
  readonly progressPct: number
  readonly masteryPct: number | null
  readonly hasContent: boolean
}

export type UnitPillarProgress = {
  readonly overallCompletionPct: number
  readonly overallMasteryPct: number
  readonly isUnitCompleted: boolean
  readonly completedPillars: number
  readonly activePillars: number
  readonly pillars: Record<PillarId, PillarStatus>
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function isLessonComplete(input: {
  readonly sectionsTotal: number
  readonly sectionsCompleted: number
  readonly readingDone: boolean
}): boolean {
  return (
    input.readingDone || (input.sectionsTotal > 0 && input.sectionsCompleted >= input.sectionsTotal)
  )
}

/**
 * حساب التقدّم الصادق للركائز الأربع (افهم · احفظ · تدرب · أجب بمنهجية)
 * دون الخلط بين إتمام القراءة وبين الإتقان الفعلي في الأسئلة والامتحانات.
 */
export function computeUnitPillarProgress(input: UnitPillarInput): UnitPillarProgress {
  const lessonHasContent = input.sectionsTotal > 0 || input.readingDone
  const lessonComplete = isLessonComplete(input)
  const lessonPct = lessonComplete
    ? 100
    : input.sectionsTotal > 0
      ? clampPct((input.sectionsCompleted / input.sectionsTotal) * 100)
      : 0

  const reviewHasContent = input.flashcardsTotal > 0 || Boolean(input.lastReviewVisited)
  const reviewPct =
    input.flashcardsTotal > 0
      ? clampPct((input.flashcardsReviewed / input.flashcardsTotal) * 100)
      : input.lastReviewVisited
        ? 100
        : 0
  const reviewThreshold = Math.min(3, input.flashcardsTotal)
  const reviewDone =
    input.flashcardsTotal > 0
      ? input.flashcardsReviewed >= input.flashcardsTotal ||
        (input.flashcardsReviewed >= reviewThreshold && input.flashcardsDue === 0)
      : Boolean(input.lastReviewVisited)

  const practiceHasContent = input.practiceTotal > 0
  const practicePct =
    input.practiceTotal > 0
      ? clampPct((input.practiceAttemptedUnique / input.practiceTotal) * 100)
      : 0
  const practiceAccuracyPct =
    input.practiceAttemptedUnique > 0
      ? clampPct((input.practiceCorrectUnique / input.practiceAttemptedUnique) * 100)
      : null
  const practiceDone =
    input.practiceTotal > 0 &&
    input.practiceAttemptedUnique >= Math.min(input.practiceTotal, 3) &&
    (practiceAccuracyPct ?? 0) >= 60

  const examHasContent = input.examTotal > 0
  const examPct =
    input.examTotal > 0 ? clampPct((input.examAttemptedUnique / input.examTotal) * 100) : 0
  const examPrecisionPct =
    input.examAttemptedUnique > 0
      ? clampPct((input.examPreciseUnique / input.examAttemptedUnique) * 100)
      : null
  const examDone = input.examTotal > 0 && input.examAttemptedUnique >= Math.min(input.examTotal, 1)

  const pillars: Record<PillarId, PillarStatus> = {
    lesson: {
      id: 'lesson',
      completed: lessonComplete,
      progressPct: lessonPct,
      masteryPct: lessonComplete ? 100 : lessonPct,
      hasContent: lessonHasContent,
    },
    review: {
      id: 'review',
      completed: reviewDone,
      progressPct: reviewPct,
      masteryPct: reviewPct,
      hasContent: reviewHasContent,
    },
    practice: {
      id: 'practice',
      completed: practiceDone,
      progressPct: practicePct,
      masteryPct: practiceAccuracyPct,
      hasContent: practiceHasContent,
    },
    exam: {
      id: 'exam',
      completed: examDone,
      progressPct: examPct,
      masteryPct: examPrecisionPct,
      hasContent: examHasContent,
    },
  }

  const activeList = Object.values(pillars).filter((p) => p.hasContent)
  const completedPillars = activeList.filter((p) => p.completed).length
  const overallCompletionPct =
    activeList.length > 0
      ? clampPct(activeList.reduce((acc, p) => acc + p.progressPct, 0) / activeList.length)
      : 0

  const masterySamples = [
    pillars.lesson.hasContent ? pillars.lesson.progressPct : null,
    pillars.review.hasContent ? pillars.review.progressPct : null,
    pillars.practice.masteryPct,
    pillars.exam.masteryPct,
  ].filter((v): v is number => v !== null)

  const overallMasteryPct =
    masterySamples.length > 0
      ? clampPct(masterySamples.reduce((acc, v) => acc + v, 0) / masterySamples.length)
      : overallCompletionPct

  const isUnitCompleted =
    activeList.length > 0 &&
    completedPillars === activeList.length &&
    lessonComplete &&
    (practiceHasContent ? practiceDone : true)

  return {
    overallCompletionPct,
    overallMasteryPct,
    isUnitCompleted,
    completedPillars,
    activePillars: activeList.length,
    pillars,
  }
}

export type UnitSequenceItem = {
  readonly id: string
  readonly titleAr: string
  readonly position: number
  readonly hasAccess: boolean
}

export function findNextRecommendedUnit(
  units: readonly UnitSequenceItem[],
  currentUnitId: string,
): UnitSequenceItem | null {
  const ordered = [...units].sort((a, b) => a.position - b.position)
  const index = ordered.findIndex((u) => u.id === currentUnitId)
  if (index === -1) return null
  const after = ordered.slice(index + 1)
  return after.find((u) => u.hasAccess) ?? after[0] ?? null
}
