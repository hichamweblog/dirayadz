import { describe, expect, it } from 'vite-plus/test'
import {
  parseBookBlocks,
  splitInlineRuns,
  splitLabelAndBody,
  stripDuplicateLeadingHeading,
} from './book-parser'

describe('splitInlineRuns', () => {
  it('separates quran and hadith spans without mutating diacritics', () => {
    const verse = '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾ [الذاريات: 56]'
    const hadith = '«مَثَلُ الْمُؤْمِنِينَ فِي تَوَادِّهِمْ وَتَرَاحُمِهِمْ» [أخرجه مسلم]'
    const runs = splitInlineRuns(`قال تعالى: ${verse}، وقال ﷺ: ${hadith}.`)

    expect(runs).toEqual([
      { type: 'plain', text: 'قال تعالى: ' },
      {
        type: 'quran',
        text: '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾',
        reference: '[الذاريات: 56]',
      },
      { type: 'plain', text: '، وقال ﷺ: ' },
      {
        type: 'hadith',
        text: '«مَثَلُ الْمُؤْمِنِينَ فِي تَوَادِّهِمْ وَتَرَاحُمِهِمْ»',
        reference: '[أخرجه مسلم]',
      },
      { type: 'plain', text: '.' },
    ])
  })

  it('keeps short emphasized terms as plain inline text', () => {
    const runs = splitInlineRuns('مصطلح «التَّمْحِيصُ» يعني التنقية.')
    expect(runs).toEqual([{ type: 'plain', text: 'مصطلح «التَّمْحِيصُ» يعني التنقية.' }])
  })
})

describe('splitLabelAndBody', () => {
  it('splits key labels before the first colon safely', () => {
    expect(splitLabelAndBody('المعنى والشرح: الإيمان يورث السكينة.')).toEqual({
      label: 'المعنى والشرح:',
      body: 'الإيمان يورث السكينة.',
    })
  })

  it('does not split on verse bracket colons', () => {
    const text = 'الآية [البقرة: 285] تدل على التوحيد.'
    expect(splitLabelAndBody(text)).toEqual({ body: text })
  })
})

describe('parseBookBlocks', () => {
  it('parses headings, callouts, bullets, and markdown tables cleanly', () => {
    const sample = [
      'أولاً: تعريف العقيدة الإسلامية',
      '1. لغة',
      'كيف يفهمها الطالب؟ تخيّل حبلاً رُبط عقدة محكمة.',
      '● التصديق الجازم: اليقين التام.',
      '▪ الإيمان بالله: أصل الأصول.',
      '| الفرد | المجتمع |',
      '| الطمأنينة | الأخوة |',
    ].join('\n')

    const segments = parseBookBlocks(sample)
    expect(segments[0]).toEqual({
      type: 'heading',
      level: 3,
      text: 'أولاً: تعريف العقيدة الإسلامية',
    })
    expect(segments[1]).toEqual({ type: 'heading', level: 4, text: '1. لغة' })
    expect(segments[2]).toEqual({
      type: 'callout',
      tone: 'understand',
      title: 'كيف يفهمها الطالب؟',
      body: 'تخيّل حبلاً رُبط عقدة محكمة.',
    })
    expect(segments[3]).toEqual({
      type: 'list',
      bulletStyle: 'primary',
      items: [{ label: 'التصديق الجازم:', body: 'اليقين التام.' }],
    })
    expect(segments[4]).toEqual({
      type: 'list',
      bulletStyle: 'sub',
      items: [{ label: 'الإيمان بالله:', body: 'أصل الأصول.' }],
    })
    expect(segments[5]).toEqual({
      type: 'table',
      headers: ['الفرد', 'المجتمع'],
      rows: [['الطمأنينة', 'الأخوة']],
    })
  })

  it('strips leading level-3 headings that duplicate the outer section header', () => {
    const segments = parseBookBlocks(
      'ثانياً: من آثار العقيدة الإسلامية\nإذا استقر هذا الإيمان في القلب.\nأ. آثار العقيدة على الفرد',
    )
    const deduped = stripDuplicateLeadingHeading(
      segments,
      'ثانياً: من آثار العقيدة الإسلامية على الفرد',
    )
    expect(deduped).toEqual([
      { type: 'paragraph', text: 'إذا استقر هذا الإيمان في القلب.' },
      { type: 'heading', level: 4, text: 'أ. آثار العقيدة على الفرد' },
    ])

    const kept = stripDuplicateLeadingHeading(segments, 'محور مختلف تماماً')
    expect(kept).toHaveLength(3)
  })

  it('orders intro, sectioned lessons, and synthesis into discrete check steps', async () => {
    const { buildBookElements, pickInitialElementIndex } = await import('./lesson-elements')
    const elements = buildBookElements({
      sections: [
        { id: 'U01-S01', title: 'أولاً: التعريف', intro: 'تمهيد القسم الأول' },
        { id: 'U01-S02', title: 'ثانياً: الآثار', intro: null },
      ],
      blocks: [
        {
          id: 'b0',
          sectionId: null,
          kind: 'introduction',
          body: 'مدخل تصوري للوحدة.',
          emphasis: [],
        },
        {
          id: 'b1',
          sectionId: 'U01-S01',
          kind: 'narrative',
          body: 'تمهيد القسم الأول بالتفصيل.',
          emphasis: [],
        },
        {
          id: 'b2',
          sectionId: 'U01-S02',
          kind: 'narrative',
          body: 'شرح الآثار.',
          emphasis: [],
        },
        {
          id: 'b3',
          sectionId: null,
          kind: 'methodology',
          body: 'دليل المصحح.',
          emphasis: [],
        },
      ],
      memorization: [{ id: 'm1', body: 'ملخص سريع للحفظ', emphasis: [] }],
      tables: [
        {
          id: 't-intro',
          sectionId: null,
          tableType: 'comparison',
          title: 'نظرة شاملة',
          header: ['أولاً', 'ثانياً'],
          rows: [['تعريف', 'آثار']],
          isComparison: false,
        },
        {
          id: 't-sec',
          sectionId: 'U01-S02',
          tableType: 'comparison',
          title: 'جدول الآثار',
          header: ['الفرد', 'المجتمع'],
          rows: [['طمأنينة', 'أخوة']],
          isComparison: true,
        },
        {
          id: 't-mem',
          sectionId: null,
          tableType: 'memorization_summary',
          title: 'مخطط الحفظ',
          header: ['العنصر', 'الخلاصة'],
          rows: [['1', 'ملخص']],
          isComparison: false,
        },
      ],
      distinctionTables: [],
      texts: [],
      rules: [],
      benefits: [],
    })

    expect(elements.map((e) => e.kind)).toEqual(['intro', 'section', 'section'])
    expect(elements[0]?.tables.map((t) => t.id)).toEqual(['t-intro'])
    expect(elements[1]?.subtitle).toBeNull()
    expect(elements[2]?.tables.map((t) => t.id)).toEqual(['t-sec'])
    expect(elements.some((element) => element.tables.some((table) => table.id === 't-mem'))).toBe(
      false,
    )
    expect(pickInitialElementIndex(elements, ['U01-S01'], null, null)).toBe(2)
  })
})
