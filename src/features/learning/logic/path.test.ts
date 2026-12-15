import { expect, it } from 'vite-plus/test'
import { sectionLinks } from './section-links'

it('only suggests questions from active same-unit concepts and sections', () => {
  const links = sectionLinks(
    'A',
    [
      { id: 'x', unit_id: 'A', section_id: 's' },
      { id: 'y', unit_id: 'B', section_id: 's' },
      { id: 'z', unit_id: 'A', section_id: 'old' },
    ],
    ['s'],
  )
  expect(links(['x', 'x', 'z', 'missing'])).toEqual(['s'])
  expect(links(['y', null])).toEqual([])
})

import { latestBy, nextStep, origin, roundSummary, writtenState } from './path'

it('never infers official attribution from an import pipeline or document name', () => {
  expect(origin('unified_json')).toBe('unknown')
  expect(origin('docx_generated')).toBe('adapted')
  expect(origin('source.docx')).toBe('document')
  expect(origin(null)).toBe('unknown')
})

it('scopes attempts to current parts and keeps partial work distinct from review', () => {
  const attempts = latestBy(
    [
      { id: 'b', revealed: true, selfAssessment: 'precise' },
      { id: 'b', revealed: true, selfAssessment: 'needs_review' },
    ],
    (a) => a.id,
  )
  expect(writtenState(['a'], attempts)).toBe('new')
  expect(writtenState(['a', 'b'], attempts)).toBe('partial')
  expect(writtenState(['b'], attempts)).toBe('reviewed')
  expect(writtenState([], attempts)).toBe('new')
})
it('prioritizes unfinished work and then scheduled recall over new practice', () => {
  const path = { resume: null, due: 2, readingDone: true, practiceLeft: 3, writingLeft: 2 }
  expect(nextStep({ ...path, resume: 'exam' })).toBe('exam')
  expect(nextStep(path)).toBe('review')
  expect(nextStep({ ...path, due: 0 })).toBe('practice')
})
it('counts distinct answers only, keeping self assessment out of accuracy', () => {
  expect(
    roundSummary(
      new Map([
        ['a', true],
        ['b', false],
        ['c', null],
      ]),
    ),
  ).toEqual({ correct: 1, wrong: ['b'], open: 1 })
})
