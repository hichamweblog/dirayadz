import { describe, expect, it } from 'vite-plus/test'
import { buildStageEntries } from './stages'

describe('buildStageEntries', () => {
  it('marks untouched stages as ready and only the derived one as current', () => {
    const entries = buildStageEntries({
      readingDone: false,
      memorizationDone: false,
      recallDue: false,
      practiceAnswered: 0,
      examAnswered: 0,
      currentStage: 'understand',
      sectionCount: 4,
      sectionsCompleted: 1,
    })
    expect(entries.map((entry) => entry.state)).toEqual([
      'current',
      'ready',
      'ready',
      'ready',
      'ready',
    ])
    expect(entries[0]?.tab).toBe('lesson')
    expect(entries[4]?.tab).toBe('exam')
  })

  it('marks the lesson complete when every curriculum section is completed', () => {
    const entries = buildStageEntries({
      readingDone: false,
      memorizationDone: false,
      recallDue: false,
      practiceAnswered: 0,
      examAnswered: 0,
      currentStage: 'memorize',
      sectionCount: 4,
      sectionsCompleted: 4,
    })

    expect(entries[0]?.state).toBe('done')
    expect(entries[0]?.hint).toBe('أكملت محاور الدرس')
    expect(entries[1]?.state).toBe('current')
  })

  it('reports a content gap instead of pretending the stage is available', () => {
    const entries = buildStageEntries({
      readingDone: true,
      memorizationDone: true,
      recallDue: false,
      practiceAnswered: 0,
      examAnswered: 0,
      gapStages: ['answer'],
      currentStage: 'answer',
    })
    expect(entries.find((entry) => entry.stage === 'answer')?.state).toBe('gap')
  })

  it('never claims mastery from reading alone', () => {
    const entries = buildStageEntries({
      readingDone: true,
      memorizationDone: true,
      recallDue: true,
      practiceAnswered: 4,
      examAnswered: 0,
    })
    const mastery = entries.find((entry) => entry.stage === 'master')
    expect(mastery?.state).not.toBe('done')
    expect(mastery?.hint).toContain('ورقة')
  })
})
