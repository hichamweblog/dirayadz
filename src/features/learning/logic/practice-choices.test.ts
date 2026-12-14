import { describe, expect, it } from 'vite-plus/test'
import { shufflePracticeChoices } from './practice-choices'

describe('shufflePracticeChoices', () => {
  it('shuffles choice objects without separating their ids from their text', () => {
    const choices = [
      { id: 'a', body: 'Correct answer' },
      { id: 'b', body: 'Distractor one' },
      { id: 'c', body: 'Distractor two' },
      { id: 'd', body: 'Distractor three' },
    ]

    expect(shufflePracticeChoices(choices, () => 0)).toEqual([
      { id: 'b', body: 'Distractor one' },
      { id: 'c', body: 'Distractor two' },
      { id: 'd', body: 'Distractor three' },
      { id: 'a', body: 'Correct answer' },
    ])
    expect(choices[0]).toEqual({ id: 'a', body: 'Correct answer' })
  })

  it('returns a separate array for empty and single-choice questions', () => {
    expect(shufflePracticeChoices([])).toEqual([])

    const onlyChoice = [{ id: 'a', body: 'Only choice' }]
    expect(shufflePracticeChoices(onlyChoice)).toEqual(onlyChoice)
    expect(shufflePracticeChoices(onlyChoice)).not.toBe(onlyChoice)
  })
})
