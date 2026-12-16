import { describe, expect, it } from 'vite-plus/test'
import { buildBookElements } from './lesson-elements'

describe('buildBookElements', () => {
  it('keeps memorization in the review pillar and joins guidance to the last lesson section', () => {
    const bacGuideline = { id: 'rule-1', title: 'ضابط الإجابة', body: 'ابدأ بتحديد المطلوب.' }
    const methodology = {
      id: 'method-1',
      sectionId: null,
      kind: 'methodology' as const,
      body: 'اقرأ السند وحدّد المطلوب.',
      emphasis: [],
    }

    const elements = buildBookElements({
      sections: [{ id: 'section-1', title: 'القواعد المنهجية', intro: null }],
      blocks: [methodology],
      memorization: [{ id: 'summary-1', body: 'ملخص الحفظ', emphasis: [] }],
      tables: [
        {
          id: 'table-1',
          sectionId: null,
          tableType: 'memorization_summary',
          title: 'ملخص الحفظ',
          header: ['العنصر'],
          rows: [['المفهوم']],
          isComparison: false,
        },
      ],
      distinctionTables: [],
      texts: [],
      rules: [bacGuideline],
      benefits: [],
    })

    expect(elements).toHaveLength(1)
    expect(elements[0]?.kind).toBe('section')
    expect(elements[0]?.blocks).toContainEqual(methodology)
    expect(elements[0]?.rules).toEqual([bacGuideline])
    expect(elements[0]?.memorization).toEqual([])
    expect(elements[0]?.tables).toEqual([])
  })

  it('keeps standalone religious texts out of lesson elements', () => {
    const text = {
      id: 'text-1',
      kind: 'athar' as const,
      body: 'شاهد تجريبي مستقل عن شرح الدرس',
      reference: 'مرجع تجريبي',
      surah: null,
      ayah: null,
    }

    const elements = buildBookElements({
      sections: [{ id: 'section-1', title: 'المحور الأول', intro: null }],
      blocks: [],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [text],
      rules: [],
      benefits: [],
    })

    expect(elements).toHaveLength(1)
    expect(elements[0]).not.toHaveProperty('texts')

    const textOnlyElements = buildBookElements({
      sections: [],
      blocks: [],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [text],
      rules: [],
      benefits: [],
    })

    expect(textOnlyElements).toEqual([])
  })
})
