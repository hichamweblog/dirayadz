import { describe, expect, it } from 'vite-plus/test'
import { splitParagraphWithCloze } from './memorization-cloze'

describe('splitParagraphWithCloze', () => {
  it('splits key phrases cleanly while preserving original diacritics verbatim', () => {
    const body = 'التوحيد لغة: الإفراد، وشرعاً: إفرادُ اللهِ بالربوبية والألوهية.'
    const segments = splitParagraphWithCloze(body, ['الإفراد', 'إفراد الله بالربوبية'])

    expect(segments.map((s) => s.text).join('')).toBe(body)
    expect(segments.filter((s) => s.phraseIndex !== null).map((s) => s.text)).toEqual([
      'الإفراد',
      'إفرادُ اللهِ بالربوبية',
    ])
  })

  it('prefers longer phrase over shorter overlapping prefix and handles empty phrases', () => {
    const body = 'من مقاصد الشريعة حفظ الدين وحفظ النفس.'
    const segments = splitParagraphWithCloze(body, ['حفظ', 'حفظ الدين'])

    expect(segments.filter((s) => s.phraseIndex !== null).map((s) => s.text)).toEqual([
      'حفظ الدين',
      'حفظ',
    ])
    expect(splitParagraphWithCloze(body, [])).toEqual([
      { text: body, phraseIndex: null, phrase: null },
    ])
  })
})
