import { describe, expect, it } from 'vite-plus/test'
import {
  buildCategorizationAnswer,
  buildMatchingAnswer,
  buildWordBankAnswer,
  formatInteractiveModelSummary,
  isValidInteractivePair,
  parseInteractionData,
  parseStudentInteractiveAnswer,
} from './interactive-practice'

describe('interactive-practice domain helpers', () => {
  it('validates aligned word_bank interaction data and answer spec', () => {
    const interaction = {
      mode: 'word_bank' as const,
      blanksCount: 2,
      bank: ['النصوص', 'القياس', 'الاجتهاد'],
      template: 'إلحاق أمر غير منصوص بحكم أمر منصوص لاشتراكهما في {{blank}} يُسمى {{blank}}.',
    }
    const spec = { blanks: ['العلة', 'القياس'] }

    expect(isValidInteractivePair('word_bank', interaction, spec)).toBe(true)
    expect(isValidInteractivePair('word_bank', interaction, { blanks: ['القياس'] })).toBe(false)
    expect(parseInteractionData(interaction, 'word_bank')?.mode).toBe('word_bank')
  })

  it('validates categorization ids cleanly and rejects duplicate or broken keys', () => {
    const interaction = {
      mode: 'categorization' as const,
      categories: [
        { id: 'c1', label: 'حكم شرعي' },
        { id: 'c2', label: 'فائدة مستنبطة' },
      ],
      items: [
        { id: 'i1', text: 'وجوب العدل في الشهادة' },
        { id: 'i2', text: 'بيان خطورة كتمان الحق' },
      ],
    }

    expect(
      isValidInteractivePair('categorization', interaction, {
        mapping: { i1: 'c1', i2: 'c2' },
      }),
    ).toBe(true)
    expect(
      isValidInteractivePair('categorization', interaction, {
        mapping: { i1: 'c1', i2: 'missing' },
      }),
    ).toBe(false)
    expect(
      isValidInteractivePair('categorization', interaction, {
        mapping: { i1: 'c1' },
      }),
    ).toBe(false)
  })

  it('builds and parses student payloads and model summaries across interactive modes', () => {
    const wbPayload = buildWordBankAnswer(['المساواة', 'العدل'])
    expect(parseStudentInteractiveAnswer(wbPayload)).toEqual({ blanks: ['المساواة', 'العدل'] })

    const catPayload = buildCategorizationAnswer({ i1: 'c1', i2: 'c2' })
    expect(parseStudentInteractiveAnswer(catPayload)).toEqual({
      assignments: { i1: 'c1', i2: 'c2' },
    })

    const matchPayload = buildMatchingAnswer({ l1: 'r2', l2: 'r1' })
    expect(parseStudentInteractiveAnswer(matchPayload)).toEqual({
      pairs: { l1: 'r2', l2: 'r1' },
    })

    const summary = formatInteractiveModelSummary(
      {
        mode: 'matching',
        left: [
          { id: 'l1', text: 'بيع تمر بتمر متفاضلاً' },
          { id: 'l2', text: 'بيع ذهب بفضة إلى أجل' },
        ],
        right: [
          { id: 'r1', text: 'ربا النسيئة' },
          { id: 'r2', text: 'ربا الفضل' },
        ],
      },
      { pairs: { l1: 'r2', l2: 'r1' } },
    )
    expect(summary).toEqual([
      'بيع تمر بتمر متفاضلاً ↔ ربا الفضل',
      'بيع ذهب بفضة إلى أجل ↔ ربا النسيئة',
    ])
  })
})
