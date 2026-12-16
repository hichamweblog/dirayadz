import { describe, expect, it } from 'vite-plus/test'
import { buildStructuredLesson, inferCleanTableTitle } from './legacy-adapter'

const SAMPLE_VERSE = '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾'

describe('legacy-adapter', () => {
  it('filters DOCX cover banner Uxx-INTRO while keeping Uxx-BLK-001 as explore starter without data loss', () => {
    const view = buildStructuredLesson({
      unit: {
        id: 'U01',
        titleAr: 'العقيدة الإسلامية وأثرها على الفرد والمجتمع',
        learningObjective: 'فهم حقيقة العقيدة وآثارها',
        archetype: 'conceptual_aqidah',
        status: 'published',
      },
      sections: [
        {
          id: 'U01-SEC-01',
          title: 'أولاً: تعريف العقيدة الإسلامية',
          intro: 'مدخل المحور الأول',
          learningObjective: 'التمييز بين اللغوي والاصطلاحي',
          position: 0,
        },
      ],
      stages: [],
      blocks: [
        {
          id: 'U01-INTRO',
          unitId: 'U01',
          sectionId: null,
          stageId: null,
          kind: 'introduction',
          title: null,
          elementType: 'starter',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'docx_s1',
          originRef: 'U01-INTRO',
          verbatimLocked: false,
          body: 'العلوم الإسلامية • بكالوريا الجزائر\n01 افهم · 02 حلّل · 03 طبّق | افهم. أجب بثقة.',
          emphasis: [],
          nodeIds: [],
          position: 0,
          status: 'published',
        },
        {
          id: 'U01-BLK-001',
          unitId: 'U01',
          sectionId: null,
          stageId: null,
          kind: 'narrative',
          title: null,
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'json_sot',
          originRef: 'U01-BLK-001',
          verbatimLocked: false,
          body: 'مدخل منهجي لفهم الدرس\nتحتوي هذه الوحدة على عنصرين رئيسيين: التعريف والآثار.',
          emphasis: [],
          nodeIds: [],
          position: 1,
          status: 'published',
        },
        {
          id: 'U01-BLK-002',
          unitId: 'U01',
          sectionId: 'U01-SEC-01',
          stageId: null,
          kind: 'narrative',
          title: null,
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'json_sot',
          originRef: 'U01-BLK-002',
          verbatimLocked: false,
          body: 'أولاً: تعريف العقيدة\n1. لغة: الشد والربط بقوة.\nكيف يفهمها الطالب؟ تخيّل حبلاً مربوطاً بإحكام.',
          emphasis: [],
          nodeIds: ['U01-K03'],
          position: 2,
          status: 'published',
        },
        {
          id: 'U01-BLK-DRAFT',
          unitId: 'U01',
          sectionId: 'U01-SEC-01',
          stageId: null,
          kind: 'narrative',
          title: 'مسودة غير منشورة',
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'editorial_cms',
          originRef: null,
          verbatimLocked: false,
          body: 'محتوى مسودة يجب ألا يظهر للطالب.',
          emphasis: [],
          nodeIds: [],
          position: 3,
          status: 'in_review',
        },
      ],
      relations: [],
      memorization: [
        {
          id: 'U01-MEM-01',
          sectionId: 'U01-SEC-01',
          body: 'تعريف العقيدة: التصديق الجازم...',
          nodeIds: ['U01-K03'],
          position: 0,
          status: 'published',
        },
      ],
      tables: [
        {
          id: 'U01-TBL-01',
          sectionId: 'U01-SEC-01',
          title: 'القسم الأول: الشرح المنهجي المفصل للدرس',
          header: ['آثار العقيدة على الفرد', 'آثار العقيدة على المجتمع'],
          rows: [['الطمأنينة', 'التماسك']],
          nodeIds: [],
          position: 0,
          status: 'published',
        },
      ],
      distinctionTables: [],
      texts: [
        {
          id: 'U01-TXT-01',
          kind: 'quran',
          body: SAMPLE_VERSE,
          reference: '[الذاريات: 56]',
          surah: 'الذاريات',
          ayah: '56',
          primaryNodeId: 'U01-K03',
          position: 0,
        },
      ],
      rules: [],
      benefits: [],
      includeUnpublished: false,
    })

    const allBodies = view.stages.flatMap((st) => st.elements.map((el) => el.body)).join('\n')
    expect(allBodies).not.toContain('01 افهم · 02 حلّل')
    expect(allBodies).not.toContain('محتوى مسودة يجب ألا يظهر للطالب')
    expect(allBodies).toContain('تحتوي هذه الوحدة على عنصرين رئيسيين')
    expect(allBodies).toContain('تخيّل حبلاً مربوطاً بإحكام')
    expect(allBodies).toContain(SAMPLE_VERSE)

    const preview = buildStructuredLesson({
      unit: {
        id: 'U01',
        titleAr: 'العقيدة الإسلامية وأثرها على الفرد والمجتمع',
        learningObjective: 'فهم حقيقة العقيدة وآثارها',
        archetype: 'conceptual_aqidah',
        status: 'published',
      },
      sections: [
        {
          id: 'U01-SEC-01',
          title: 'أولاً: تعريف العقيدة الإسلامية',
          intro: null,
          learningObjective: null,
          position: 0,
        },
      ],
      stages: [],
      blocks: [
        {
          id: 'U01-BLK-DRAFT',
          unitId: 'U01',
          sectionId: 'U01-SEC-01',
          stageId: null,
          kind: 'narrative',
          title: 'مسودة قيد المراجعة',
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'editorial_cms',
          originRef: null,
          verbatimLocked: false,
          body: 'نص المراجعة الظاهر في المعاينة فقط.',
          emphasis: [],
          nodeIds: [],
          position: 0,
          status: 'in_review',
        },
      ],
      relations: [],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [],
      rules: [],
      benefits: [],
      includeUnpublished: true,
    })

    expect(
      preview.stages
        .flatMap((s) => s.elements)
        .map((e) => e.body)
        .join('\n'),
    ).toContain('نص المراجعة الظاهر في المعاينة فقط')
  })

  it('replaces generic section titles on content_tables using table column headers', () => {
    const clean = inferCleanTableTitle('القسم الأول: الشرح المنهجي المفصل للدرس', [
      'أولاً: أسباب الانحراف',
      'ثانياً: وسائل التثبيت',
    ])
    expect(clean).toBe('أسباب الانحراف ← وسائل التثبيت')
  })
})
