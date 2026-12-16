import { describe, expect, it } from 'vite-plus/test'
import { computeUnitPillarProgress, findNextRecommendedUnit } from './pillar-progress'

describe('computeUnitPillarProgress', () => {
  it('computes honest completion and mastery separately across all 4 pillars', () => {
    const progress = computeUnitPillarProgress({
      sectionsTotal: 4,
      sectionsCompleted: 4,
      readingDone: true,
      flashcardsTotal: 10,
      flashcardsReviewed: 6,
      flashcardsDue: 0,
      practiceTotal: 8,
      practiceAttemptedUnique: 4,
      practiceCorrectUnique: 3,
      examTotal: 3,
      examAttemptedUnique: 2,
      examPreciseUnique: 2,
    })

    expect(progress.pillars.lesson.completed).toBe(true)
    expect(progress.pillars.review.completed).toBe(true)
    expect(progress.pillars.practice.completed).toBe(true)
    expect(progress.pillars.exam.completed).toBe(true)
    expect(progress.isUnitCompleted).toBe(true)
    expect(progress.completedPillars).toBe(4)
    expect(progress.overallCompletionPct).toBe(69)
    expect(progress.overallMasteryPct).toBe(84)
  })

  it('does not mark unit completed when reading is done but practice accuracy is below threshold', () => {
    const progress = computeUnitPillarProgress({
      sectionsTotal: 3,
      sectionsCompleted: 3,
      readingDone: true,
      flashcardsTotal: 6,
      flashcardsReviewed: 6,
      flashcardsDue: 0,
      practiceTotal: 6,
      practiceAttemptedUnique: 4,
      practiceCorrectUnique: 1,
      examTotal: 2,
      examAttemptedUnique: 1,
      examPreciseUnique: 1,
    })

    expect(progress.pillars.lesson.completed).toBe(true)
    expect(progress.pillars.practice.completed).toBe(false)
    expect(progress.isUnitCompleted).toBe(false)
  })

  it('selects next accessible unit after the current one', () => {
    const units = [
      { id: 'U01', titleAr: 'العقيدة الإسلامية', position: 1, hasAccess: true },
      { id: 'U02', titleAr: 'القرآن والعقل', position: 2, hasAccess: true },
      { id: 'U03', titleAr: 'الصحة النفسية', position: 3, hasAccess: false },
    ]
    expect(findNextRecommendedUnit(units, 'U01')?.id).toBe('U02')
    expect(findNextRecommendedUnit(units, 'U02')?.id).toBe('U03')
    expect(findNextRecommendedUnit(units, 'U03')).toBeNull()
  })
})
