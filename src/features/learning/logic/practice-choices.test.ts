import { describe, expect, it } from 'vite-plus/test'
import {
  hasPositionalChoiceReference,
  shufflePracticeChoices,
  visiblePracticeChoices,
} from './practice-choices'

describe('practice choice ordering', () => {
  it('shuffles complete choice objects while preserving the authored objects', () => {
    const choices = [
      { id: 'a', body: 'first' },
      { id: 'b', body: 'second' },
      { id: 'c', body: 'third' },
    ]
    expect(shufflePracticeChoices(choices, () => 0)).toEqual([
      { id: 'b', body: 'second' },
      { id: 'c', body: 'third' },
      { id: 'a', body: 'first' },
    ])
    expect(choices.map((choice) => choice.id)).toEqual(['a', 'b', 'c'])
  })

  it('detects legacy rationales that refer to an option by position', () => {
    expect(hasPositionalChoiceReference('الخيار الثاني يمثل معنى آخر.')).toBe(true)
    expect(hasPositionalChoiceReference('الخيارات الثلاثة الأولى صحيحة.')).toBe(true)
    expect(hasPositionalChoiceReference('لأن الإجابة مرتبطة بمعنى الآية.')).toBe(false)
    expect(hasPositionalChoiceReference(null)).toBe(false)
  })

  it('hides choices from the previous question while the next question is initializing', () => {
    const previousChoices = [{ id: 'old', body: 'old question choice' }]

    expect(visiblePracticeChoices('question-2', 'question-1', previousChoices)).toEqual([])
  })

  it('shows choices only when they belong to the current question', () => {
    const currentChoices = [{ id: 'current', body: 'current question choice' }]

    expect(visiblePracticeChoices('question-2', 'question-2', currentChoices)).toBe(currentChoices)
  })
})
