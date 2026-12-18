import { describe, expect, it } from 'vitest'
import { hasPositionalChoiceReference, shufflePracticeChoices } from './practice-choices'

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
})
