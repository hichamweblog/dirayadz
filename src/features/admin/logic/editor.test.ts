import { expect, it } from 'vite-plus/test'
import { duplicateQuestion } from './editor'
import { bounds, orderFilters, questionsFilter } from './queues'

it('copies written text exactly into an independent suggested draft', () => {
  const original = {
    id: 'parent',
    kind: 'bac',
    status: 'published',
    year: 2025,
    source: 'paper',
    prompt: '  سؤال  ',
    subQuestions: [{ uid: 'old', id: 'child', nodeIds: ['n'], modelAnswer: 'نموذج' }],
  }
  const copy = duplicateQuestion(original, 8)
  expect(copy).toMatchObject({
    kind: 'suggested',
    status: 'draft',
    year: null,
    source: 'paper',
    prompt: original.prompt,
    position: 8,
    subQuestions: [{ id: null, modelAnswer: 'نموذج', nodeIds: ['n'] }],
  })
  expect(copy).not.toHaveProperty('id')
  expect(copy.subQuestions).not.toEqual(original.subQuestions)
  expect(original.subQuestions[0].id).toBe('child')
})
it('keeps page bounds disjoint and rejects invalid filters', () => {
  expect(bounds(1)[1] + 1).toBe(bounds(2)[0])
  expect(orderFilters.safeParse({ page: 0 }).success).toBe(false)
  expect(questionsFilter.safeParse({ difficulty: 6 }).success).toBe(false)
  expect(
    questionsFilter.parse({ unit: 'U01', section: 'U01-S1', concept: 'U01-N1' }),
  ).toMatchObject({ unit: 'U01', section: 'U01-S1', concept: 'U01-N1' })
})
