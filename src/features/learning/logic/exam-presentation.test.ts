import { describe, expect, it } from 'vite-plus/test'
import {
  buildExamAttemptBatch,
  getRevealedStudentAnswer,
  hasAttemptedSubQuestion,
} from './exam-presentation'

describe('hasAttemptedSubQuestion', () => {
  it('does not reveal question guidance before any sub-question attempt', () => {
    expect(hasAttemptedSubQuestion(['sub-1', 'sub-2'], new Set())).toBe(false)
  })

  it('reveals question guidance after any sub-question attempt', () => {
    expect(hasAttemptedSubQuestion(['sub-1', 'sub-2'], new Set(['sub-2']))).toBe(true)
  })
})

describe('buildExamAttemptBatch', () => {
  it('submits every unanswered part together and skips parts already submitted', () => {
    expect(
      buildExamAttemptBatch(
        [{ id: 'sub-1' }, { id: 'sub-2' }, { id: 'sub-3' }],
        new Map([
          ['sub-1', 'محاولة أولى'],
          ['sub-2', 'محاولة ثانية'],
          ['sub-3', ''],
        ]),
        new Set(['sub-1']),
      ),
    ).toEqual([
      { subQuestionId: 'sub-2', studentAnswer: 'محاولة ثانية' },
      { subQuestionId: 'sub-3', studentAnswer: '' },
    ])
  })
})

describe('getRevealedStudentAnswer', () => {
  it('keeps the submitted student answer visible after the model answer is revealed', () => {
    expect(getRevealedStudentAnswer('إجابة الطالب', 'إجابة محفوظة')).toBe('إجابة الطالب')
    expect(getRevealedStudentAnswer(null, 'إجابة محفوظة')).toBe('إجابة محفوظة')
  })
})
