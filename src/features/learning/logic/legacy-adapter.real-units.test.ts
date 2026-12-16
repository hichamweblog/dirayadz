import { describe, expect, it } from 'vite-plus/test'
import { buildStructuredLesson } from './legacy-adapter'

const QURAN_U01 = '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾'
const QURAN_U12 = '﴿لِّلرِّجَالِ نَصِيبٌ مِّمَّا تَرَكَ الْوَالِدَانِ وَالْأَقْرَبُونَ﴾'
const HADITH_U05 = '«لا ضرر ولا ضرار»'

describe('legacy-adapter real-unit pedagogical reconstructions', () => {
  it('reconstructs U01 (conceptual_aqidah) preserving Qur’an verbatim and isolating drafts', () => {
    const view = buildStructuredLesson({
      unit: {
        id: 'U01',
        titleAr: 'العقيدة الإسلامية وأثرها على الفرد والمجتمع',
        learningObjective: 'يتعرف على حقيقة العقيدة الإسلامية وأصولها وآثارها',
        archetype: 'conceptual_aqidah',
        status: 'published',
      },
      sections: [
        {
          id: 'U01-SEC-01',
          title: 'أولاً: مفهوم العقيدة الإسلامية وأصولها',
          intro: 'مدخل مفاهيمي',
          learningObjective: 'التمييز بين المعنى اللغوي والاصطلاحي',
          position: 0,
        },
        {
          id: 'U01-SEC-02',
          title: 'ثانياً: آثار العقيدة على الفرد والمجتمع',
          intro: 'ربط الإيمان بالسلوك',
          learningObjective: 'استخراج الآثار النفسية والاجتماعية',
          position: 1,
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
          body: 'العلوم الإسلامية • بكالوريا الجزائر\n01 افهم · 02 حلّل · 03 طبّق',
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
          elementType: 'starter',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'json_sot',
          originRef: 'U01-BLK-001',
          verbatimLocked: false,
          body: 'خريطة الدرس: تبدأ الوحدة بضبط مفهوم العقيدة ثم تنتقل إلى أصولها وآثارها في الحياة.',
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
          elementType: 'concept_definition',
          pedagogicalFocus: 'memorize',
          metadata: {},
          originSource: 'json_sot',
          originRef: 'U01-BLK-002',
          verbatimLocked: false,
          body: 'تعريف العقيدة الإسلامية:\nلغة: من العقد وهو الشد والربط بقوة.\nاصطلاحاً: التصديق الجازم بوجود الله وملائكته وكتبه ورسله واليوم الآخر والقدر خيره وشره.\nكيف يفهمها الطالب؟ كما يربط العقدُ الخيوطَ بإحكام، تربط العقيدة قلب المؤمن بالحقائق الثابتة.',
          emphasis: [],
          nodeIds: ['U01-K01'],
          position: 2,
          status: 'published',
        },
        {
          id: 'U01-BLK-ARCHIVED',
          unitId: 'U01',
          sectionId: 'U01-SEC-02',
          stageId: null,
          kind: 'narrative',
          title: 'عنصر مؤرشف',
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'editorial_cms',
          originRef: null,
          verbatimLocked: false,
          body: 'نص مؤرشف غير متاح للطلبة.',
          emphasis: [],
          nodeIds: [],
          position: 3,
          status: 'archived',
        },
      ],
      relations: [],
      memorization: [
        {
          id: 'U01-MEM-01',
          sectionId: 'U01-SEC-02',
          body: 'أهم الآثار الفردية: تعرف الإنسان على ذاته ومصيره، الاستقامة، الطمأنينة النفسية.',
          nodeIds: ['U01-K05'],
          position: 0,
          status: 'published',
        },
      ],
      tables: [],
      distinctionTables: [
        {
          id: 'U01-DT-01',
          sectionId: 'U01-SEC-02',
          title: 'التمييز بين الأثر الفردي والأثر الاجتماعي',
          columns: ['مجال الأثر', 'المظهر التطبيقي'],
          rows: [
            ['على الفرد', 'الطمأنينة والاستقامة والبعد عن الجريمة'],
            ['على المجتمع', 'الأخوة والتضامن والصلاح والإصلاح'],
          ],
          goldenRule:
            'كل أثر يقوم به الشخص داخل نفسه أو سلوكه الفردي فهو فردي، وما يتحقق بتعاون الجماعة فهو اجتماعي.',
          nodeIds: ['U01-K05'],
          position: 0,
          status: 'published',
        },
      ],
      texts: [
        {
          id: 'U01-TXT-01',
          kind: 'quran',
          body: QURAN_U01,
          reference: '[الذاريات: 56]',
          surah: 'الذاريات',
          ayah: '56',
          primaryNodeId: 'U01-K01',
          position: 0,
        },
      ],
      rules: [],
      benefits: [],
      includeUnpublished: false,
    })

    expect(view.isLegacyDerived).toBe(true)
    expect(view.skippedBannerIds).toContain('U01-INTRO')
    const allElements = view.stages.flatMap((s) => s.elements)
    expect(allElements.some((el) => el.body.includes('01 افهم · 02 حلّل'))).toBe(false)
    expect(allElements.some((el) => el.body.includes('نص مؤرشف غير متاح للطلبة'))).toBe(false)
    expect(allElements.some((el) => el.body === QURAN_U01)).toBe(true)
    expect(allElements.some((el) => el.metadata.goldenRule?.includes('كل أثر يقوم به الشخص'))).toBe(
      true,
    )
  })

  it('supports U05 (usuli_legislative) custom lesson stages and explicit scientific relations', () => {
    const view = buildStructuredLesson({
      unit: {
        id: 'U05',
        titleAr: 'مقاصد الشريعة الإسلامية',
        learningObjective: 'يستنتج بأن أحكام الشريعة تهدف إلى حفظ مصالح الناس',
        archetype: 'usuli_legislative',
        status: 'published',
      },
      sections: [
        {
          id: 'U05-SEC-01',
          title: 'أولاً: مفهوم مقاصد الشريعة وأقسامها',
          intro: null,
          learningObjective: 'التمييز بين الضروريات والحاجيات والتحسينيات',
          position: 0,
        },
      ],
      stages: [
        {
          id: 'U05-STG-EXPLORE',
          unitId: 'U05',
          sectionId: null,
          stageType: 'explore',
          title: 'التمهيد المقاصدي',
          goal: 'استشعار حكمة التشريع من جلب المنافع ودرء المفاسد',
          displayMode: 'guided_cards',
          position: 0,
          isEnabled: true,
          status: 'published',
        },
        {
          id: 'U05-STG-UNDERSTAND',
          unitId: 'U05',
          sectionId: 'U05-SEC-01',
          stageType: 'understand',
          title: 'بناء الكليات والمقاصد',
          goal: 'ضبط الدليل التشريعي ووجه الاستدلال',
          displayMode: 'guided_cards',
          position: 1,
          isEnabled: true,
          status: 'published',
        },
      ],
      blocks: [
        {
          id: 'U05-EL-01',
          unitId: 'U05',
          sectionId: 'U05-SEC-01',
          stageId: 'U05-STG-UNDERSTAND',
          kind: 'narrative',
          title: 'دليل دفع الضرر',
          elementType: 'scriptural_evidence',
          pedagogicalFocus: 'understand',
          metadata: {
            textId: 'U05-TXT-01',
            inferenceAspect: 'تقرّر القاعدة النبوية أصل حفظ النفس والمال بمنع الإضرار.',
          },
          originSource: 'json_sot',
          originRef: 'U05-TXT-01',
          verbatimLocked: true,
          body: HADITH_U05,
          emphasis: [],
          nodeIds: ['U05-K02'],
          position: 0,
          status: 'published',
        },
      ],
      relations: [
        {
          id: 'U05-REL-01',
          unitId: 'U05',
          sourceType: 'lesson_block',
          sourceId: 'U05-EL-01',
          relationType: 'infers_from',
          targetType: 'religious_text',
          targetId: 'U05-TXT-01',
          note: 'استنباط أصل رفع الحرج وحفظ الضروريات',
        },
      ],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [
        {
          id: 'U05-TXT-01',
          kind: 'hadith',
          body: HADITH_U05,
          reference: 'رواه ابن ماجه والدارقطني',
          surah: null,
          ayah: null,
          primaryNodeId: 'U05-K02',
          position: 0,
        },
      ],
      rules: [],
      benefits: [],
      includeUnpublished: false,
    })

    expect(view.isLegacyDerived).toBe(false)
    expect(view.stages.map((s) => s.id)).toEqual(['U05-STG-EXPLORE', 'U05-STG-UNDERSTAND'])
    const evidenceEl = view.stages[1]?.elements[0]
    expect(evidenceEl?.elementType).toBe('scriptural_evidence')
    expect(evidenceEl?.linkedText?.body).toBe(HADITH_U05)
    expect(evidenceEl?.relationsOut).toHaveLength(1)
    expect(evidenceEl?.relationsOut[0]?.targetId).toBe('U05-TXT-01')
  })

  it('reconstructs U12 (applied_fiqh merged unit) cleaning generic table headers without altering Qur’an', () => {
    const view = buildStructuredLesson({
      unit: {
        id: 'U12',
        titleAr: 'مدخل إلى علم الميراث والورثة وطرق ميراثهم',
        learningObjective: 'يتعرف على نظام الإسلام في تقسيم التركات والحقوق المتعلقة بها',
        archetype: 'applied_fiqh',
        status: 'published',
      },
      sections: [
        {
          id: 'U12-SEC-01',
          title: 'أولاً: مفهوم الميراث وأركانه وموانعه',
          intro: null,
          learningObjective: 'ضبط قاعدة تَدُومْ وموانع الإرث السبعة',
          position: 0,
        },
      ],
      stages: [],
      blocks: [
        {
          id: 'U12-BLK-001',
          unitId: 'U12',
          sectionId: 'U12-SEC-01',
          stageId: null,
          kind: 'narrative',
          title: null,
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: {},
          originSource: 'json_sot',
          originRef: 'U12-BLK-001',
          verbatimLocked: false,
          body: `الحقوق المتعلقة بالتركة مرتبة في عبارة (تَدُومْ).\nالدليل: ${QURAN_U12}`,
          emphasis: [],
          nodeIds: ['U12-K03'],
          position: 0,
          status: 'published',
        },
      ],
      relations: [],
      memorization: [
        {
          id: 'U12-MEM-01',
          sectionId: 'U12-SEC-01',
          body: 'موانع الميراث محصورة في (عِشْ لَكَ رِزْقٌ).',
          nodeIds: [],
          position: 0,
          status: 'published',
        },
      ],
      tables: [
        {
          id: 'U12-TBL-01',
          sectionId: 'U12-SEC-01',
          title: 'القسم الأول: الشرح المنهجي المفصل للدرس',
          header: ['طرق الميراث', 'المستحقون لها'],
          rows: [['الفرض', 'أصحاب الفروض الستة']],
          nodeIds: [],
          position: 0,
          status: 'published',
        },
      ],
      distinctionTables: [],
      texts: [
        {
          id: 'U12-TXT-01',
          kind: 'quran',
          body: QURAN_U12,
          reference: '[النساء: 7]',
          surah: 'النساء',
          ayah: '7',
          primaryNodeId: 'U12-K03',
          position: 0,
        },
      ],
      rules: [],
      benefits: [],
      includeUnpublished: false,
    })

    const allElements = view.stages.flatMap((s) => s.elements)
    expect(allElements.some((el) => el.body.includes(QURAN_U12))).toBe(true)
    const tableEl = allElements.find((el) => el.id === 'U12-TBL-01')
    expect(tableEl?.title).toBe('طرق الميراث ← المستحقون لها')
    expect(tableEl?.title).not.toContain('القسم الأول')
  })
})
