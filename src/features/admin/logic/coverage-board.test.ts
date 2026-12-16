import { describe, expect, it } from 'vite-plus/test'
import { buildUnitRows, methodologyCountFor, parseCoverageBoard } from './coverage-board'

const boardFixture = {
  units: [
    {
      id: 'U02',
      title: 'العقيدة',
      status: 'published',
      isFree: false,
      sections: [
        {
          id: 'U02-S1',
          title: 'الأسماء الحسنى',
          learningObjective: 'أن يستخرج المتعلّم الحكم من النص',
          nodeCount: 3,
          lessonBlockCount: 4,
          summaryCount: 2,
          flashcardCount: 6,
          typedFlashcardCount: 5,
          mindmapNodeCount: 4,
          religiousTextCount: 2,
          practice: [
            {
              status: 'published',
              selectionMode: 'single',
              correctChoiceIds: ['a'],
              modelAnswer: 'الجواب',
            },
          ],
          examSub: [{ status: 'published', modelAnswer: 'نموذج' }],
          commandVerbs: ['استخرج'],
        },
        {
          id: 'U02-S2',
          title: 'تقسيم فارغ',
          learningObjective: null,
          nodeCount: 0,
          lessonBlockCount: 0,
          summaryCount: 0,
          flashcardCount: 0,
          typedFlashcardCount: 0,
          mindmapNodeCount: 0,
          religiousTextCount: 0,
          practice: [],
          examSub: [],
          commandVerbs: [],
        },
      ],
    },
  ],
  summaryCounts: { practiceWithoutKey: 101, nodesWithoutSection: 3 },
  methodologyFrameworks: [
    { id: 'f1', command_verb: 'استخرج', approved: true, steps: ['اقرأ', 'حدّد'] },
    { id: 'f2', command_verb: 'علّل', approved: false, steps: [] },
  ],
}

describe('parseCoverageBoard', () => {
  it('reads units, summary gaps and frameworks without inventing values', () => {
    const board = parseCoverageBoard(boardFixture)
    expect(board.units[0]?.sections).toHaveLength(2)
    expect(board.units[0]?.sections[0]?.practice[0]?.correctChoiceIds).toEqual(['a'])
    expect(board.summaryCounts.practiceWithoutKey).toBe(101)
    expect(board.methodologyFrameworks.map((fw) => fw.approved)).toEqual([true, false])
  })

  it('survives malformed payloads', () => {
    const board = parseCoverageBoard({ units: [null, { id: 'U03' }], summaryCounts: 'x' })
    expect(board.units).toHaveLength(2)
    expect(board.units[1]?.sections).toEqual([])
    expect(board.summaryCounts).toEqual({})
    expect(board.methodologyFrameworks).toEqual([])
  })

  it('counts only approved frameworks that match the section verbs', () => {
    const board = parseCoverageBoard(boardFixture)
    const [first, second] = board.units[0]?.sections ?? []
    expect(first ? methodologyCountFor(first, board.methodologyFrameworks) : 0).toBe(1)
    expect(second ? methodologyCountFor(second, board.methodologyFrameworks) : 0).toBe(0)
  })
})

describe('buildUnitRows', () => {
  it('marks stages that cannot be served because a section has no material', () => {
    const board = parseCoverageBoard(boardFixture)
    const [row] = buildUnitRows(board)
    expect(row?.unit.id).toBe('U02')
    // تقسيم واحد مكتمل وتقسيم فارغ: لا مرحلة تُعتبر كاملة
    expect(row?.coverage.stages.understand.level).toBe('partial')
    expect(row?.coverage.stages.master.level).not.toBe('full')
    expect(row?.sectionsWithoutObjective).toBe(1)
    expect(row?.sectionsWithoutNodes).toBe(1)
  })

  it('never reports a blocked stage for a fully covered unit', () => {
    const section = structuredClone(boardFixture.units[0]?.sections[0])
    const board = parseCoverageBoard({
      units: [
        { id: 'U04', title: 'مكتملة', status: 'published', isFree: false, sections: [section] },
      ],
      summaryCounts: {},
      methodologyFrameworks: [],
    })
    const [row] = buildUnitRows(board)
    expect(row?.blockedStages).toEqual([])
    expect(row?.coverage.servableStages.length).toBeGreaterThan(0)
  })

  it('recognizes true_false and interactive practice answer specs in coverage calculation', () => {
    const baseSection = boardFixture.units[0]?.sections[0]
    if (!baseSection) throw new Error('missing fixture section')
    const interactiveSection = {
      ...baseSection,
      practice: [
        {
          status: 'published',
          selectionMode: 'true_false',
          correctChoiceIds: ['true'],
          modelAnswer: null,
        },
        {
          status: 'published',
          selectionMode: 'word_bank',
          correctChoiceIds: [],
          modelAnswer: null,
          hasInteractiveKey: true,
        },
        {
          status: 'published',
          selectionMode: 'categorization',
          correctChoiceIds: [],
          modelAnswer: null,
          hasInteractiveKey: false,
        },
      ],
    }
    const board = parseCoverageBoard({
      units: [
        {
          id: 'U05',
          title: 'تفاعلي',
          status: 'published',
          isFree: false,
          sections: [interactiveSection],
        },
      ],
      summaryCounts: {},
      methodologyFrameworks: [],
    })
    const items = board.units[0]?.sections[0]?.practice ?? []
    expect(items.map((i) => i.hasInteractiveKey)).toEqual([false, true, false])
    const [row] = buildUnitRows(board)
    expect(row?.coverage.stages.answer.level).not.toBe('missing')
  })
})
