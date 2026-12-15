import { describe, expect, it } from 'vite-plus/test'
import {
  canServeStage,
  computeSectionStageLevels,
  computeUnitCoverage,
  defaultGuidanceForStage,
  type PracticeMaterial,
  type SectionMaterial,
  weakestStage,
} from './coverage'

function material(overrides: Partial<SectionMaterial> = {}): SectionMaterial {
  return {
    sectionId: 's1',
    sectionTitle: 'تقسيم',
    lessonBlockCount: 4,
    mindmapNodeCount: 3,
    summaryCount: 3,
    flashcardCount: 5,
    typedFlashcardCount: 5,
    religiousTextCount: 2,
    practice: publishedPractice(4),
    examSub: [
      { status: 'published', modelAnswer: 'الجواب' },
      { status: 'published', modelAnswer: 'الجواب' },
      { status: 'published', modelAnswer: 'الجواب' },
    ],
    methodologyTemplateCount: 2,
    ...overrides,
  }
}

function publishedPractice(count: number): PracticeMaterial[] {
  return Array.from({ length: count }, (_unused, index) => ({
    status: 'published' as const,
    selectionMode: 'single' as const,
    correctChoiceIds: [`c${index}`],
    modelAnswer: null,
  }))
}

describe('computeSectionStageLevels', () => {
  it('marks answer stage missing when practice items have no usable key', () => {
    const levels = computeSectionStageLevels(
      material({
        practice: [
          { status: 'published', selectionMode: 'open', correctChoiceIds: [], modelAnswer: null },
          { status: 'draft', selectionMode: 'single', correctChoiceIds: ['a'], modelAnswer: null },
        ],
      }),
    )
    expect(levels.answer).toBe('missing')
  })

  it('keeps memorization available but recall blocked when cards are untyped', () => {
    const levels = computeSectionStageLevels(material({ typedFlashcardCount: 0 }))
    expect(levels.memorize).toBe('full')
    expect(levels.recall).toBe('missing')
  })

  it('treats a section with a summary but no cards as missing for memorization', () => {
    const levels = computeSectionStageLevels(
      material({ summaryCount: 2, flashcardCount: 0, typedFlashcardCount: 0 }),
    )
    expect(levels.memorize).toBe('missing')
  })

  it('downgrades mastery to partial when no approved methodology template exists', () => {
    const levels = computeSectionStageLevels(material({ methodologyTemplateCount: 0 }))
    expect(levels.master).toBe('partial')
  })

  it('is partial when a single lesson block exists', () => {
    expect(computeSectionStageLevels(material({ lessonBlockCount: 1 })).understand).toBe('partial')
    expect(computeSectionStageLevels(material({ lessonBlockCount: 0 })).understand).toBe('missing')
  })
})

describe('computeUnitCoverage', () => {
  it('rolls up to partial when only some sections are covered', () => {
    const coverage = computeUnitCoverage([
      material({ sectionId: 's1' }),
      material({ sectionId: 's2', lessonBlockCount: 0, practice: [], examSub: [] }),
    ])
    expect(coverage.totalSections).toBe(2)
    expect(coverage.stages.understand.level).toBe('partial')
    expect(coverage.stages.understand.coveredSections).toBe(1)
    expect(coverage.stages.answer.level).toBe('partial')
    expect(coverage.stages.master.level).toBe('partial')
  })

  it('lists blockers with counts so admins know what to author next', () => {
    const coverage = computeUnitCoverage([
      material({ sectionId: 's1', typedFlashcardCount: 0 }),
      material({ sectionId: 's2', typedFlashcardCount: 0 }),
    ])
    expect(coverage.stages.recall.level).toBe('missing')
    expect(coverage.stages.recall.blockers.join(' ')).toContain('card_type')
    expect(canServeStage(coverage, 'recall')).toBe(false)
    expect(coverage.servableStages).toContain('answer')
  })

  it('reports every stage full for a complete unit and no blockers', () => {
    const coverage = computeUnitCoverage([material({ sectionId: 's1' })])
    expect(coverage.servableStages).toHaveLength(5)
    expect(weakestStage(coverage)).toBeNull()
    expect(Object.values(coverage.stages).every((stage) => stage.blockers.length === 0)).toBe(true)
    expect(defaultGuidanceForStage(coverage)).toEqual([
      { stage: 'understand', level: 'semi_guided' },
      { stage: 'memorize', level: 'semi_guided' },
      { stage: 'recall', level: 'semi_guided' },
      { stage: 'answer', level: 'semi_guided' },
      { stage: 'master', level: 'semi_guided' },
    ])
  })

  it('names the weakest stage first in authoring order', () => {
    const coverage = computeUnitCoverage([material({ sectionId: 's1', practice: [] })])
    expect(weakestStage(coverage)).toBe('answer')
    expect(canServeStage(coverage, 'answer')).toBe(false)
  })

  it('is missing when no section exists at all', () => {
    const coverage = computeUnitCoverage([])
    expect(coverage.stages.understand.level).toBe('missing')
    expect(coverage.servableStages).toHaveLength(0)
  })
})
