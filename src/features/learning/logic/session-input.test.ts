import { describe, expect, it } from 'vite-plus/test'
import { inputAfterSessionItemChange } from './session-input'

describe('inputAfterSessionItemChange', () => {
  it('clears the previous answer and choices before a different question is shown', () => {
    expect(
      inputAfterSessionItemChange('question-1', 'question-2', {
        answer: 'answer from question 1',
        selected: ['choice-1'],
      }),
    ).toEqual({ answer: '', selected: [] })
  })

  it('preserves input when refreshing the same question', () => {
    const currentInput = { answer: 'draft answer', selected: ['choice-1'] }

    expect(inputAfterSessionItemChange('question-1', 'question-1', currentInput)).toEqual(
      currentInput,
    )
  })
})
