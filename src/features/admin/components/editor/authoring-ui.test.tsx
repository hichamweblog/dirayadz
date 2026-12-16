import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vite-plus/test'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to?: string }) => (
    <a href={to ?? '#'}>{children}</a>
  ),
  useRouter: () => ({
    invalidate: async () => undefined,
  }),
}))

import { DraftContext } from '../../hooks/use-editor-drafts'
import { buildPreviewLesson, buildPreviewReview } from '../../hooks/useAuthoringStudio'
import { buildUnitRows, parseCoverageBoard, SUMMARY_LABELS } from '../../logic/coverage-board'
import { CoverageBoardTable } from '../CoverageBoard'
import { ExamWysiwygTab } from '../cms/ExamWysiwygTab'
import { LessonWysiwygTab } from '../cms/LessonWysiwygTab'
import { PracticeForm } from '../cms/PracticeAndExamForms'
import { PracticeWysiwygTab } from '../cms/PracticeWysiwygTab'
import { ReviewMindmapEditor } from '../cms/ReviewMindmapEditor'
import { ReviewWysiwygTab } from '../cms/ReviewWysiwygTab'
import { UnitVideoBar } from '../cms/UnitVideoBar'
import { AuthoringHeader } from './AuthoringHeader'
import { AuthoringMethodologyBar } from './AuthoringMethodologyBar'
import { StudentPreviewPane } from './StudentPreviewPane'

const VERIFIED_QURAN = '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾'
const BANK_ONLY_TEXT = 'شاهد تجريبي محفوظ في البنك فقط'

describe('4-pillar authoring studio UI rendering', () => {
  it('renders AuthoringHeader with all 4 curriculum pillars, reference tab, and live student preview tab', () => {
    const html = renderToStaticMarkup(
      <AuthoringHeader
        unitTitle="العقيدة الإسلامية وأثرها على الفرد والمجتمع"
        status="published"
        mode="understand"
        counts={{ sections: 4, memorize: 12, practice: 8, exam: 3, nodes: 5 }}
        onModeChange={() => undefined}
        draftsCount={2}
        revisionsCount={6}
        showRevisions={false}
        showMeta={false}
        onToggleRevisions={() => undefined}
        onToggleMeta={() => undefined}
      />,
    )

    expect(html).toContain('1. افهم (4)')
    expect(html).toContain('2. احفظ (12)')
    expect(html).toContain('3. تدرب (8)')
    expect(html).toContain('4. أجب بمنهجية (3)')
    expect(html).toContain('المرجع (5)')
    expect(html).toContain('معاينة الطالب الحية')
    expect(html).toContain('2 تعديلات قيد التحرير')
  })

  it('renders UnitVideoBar inside Pillar 1 authoring', () => {
    const html = renderToStaticMarkup(
      <UnitVideoBar
        initialVideoUrl="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        busy={false}
        onSaveVideo={async () => true}
      />,
    )
    expect(html).toContain('فيديو شرح الدرس')
    expect(html).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  })

  it('renders StudentPreviewPane switching cleanly between Pillar 1 (افهم) and Pillar 2 (احفظ) with mobile viewport', () => {
    const lessonData = {
      unitId: 'U01',
      unitTitle: 'العقيدة الإسلامية',
      scope: 'preview:U01',
      officialUnitNumbers: [1],
      objective: 'فهم أثر العقيدة',
      videoUrl: null,
      sections: [{ id: 'S1', title: 'أولاً: المفهوم', intro: null }],
      blocks: [
        {
          id: 'B0',
          sectionId: 'S1',
          kind: 'narrative' as const,
          body: `الشاهد الشرعي: ${VERIFIED_QURAN}`,
          emphasis: [],
        },
        {
          id: 'B1',
          sectionId: 'S1',
          kind: 'methodology' as const,
          body: 'ركّز على الدليل مع وجه الاستدلال.',
          emphasis: [],
        },
      ],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [
        {
          id: 'T1',
          kind: 'athar' as const,
          body: BANK_ONLY_TEXT,
          reference: 'مرجع تجريبي',
          surah: null,
          ayah: null,
        },
      ],
      rules: [],
      benefits: [],
      readingCompletedAt: null,
      completedSectionIds: [],
      lastItemId: null,
    }

    const reviewPreview = {
      mindmap: {
        title: 'خريطة الوحدة',
        rootTitle: 'العقيدة',
        nodes: [
          {
            id: 'N1',
            parentId: null,
            title: 'التعريف',
            summaryContent: 'الإيمان الجازم.',
            memorizationId: null,
            nodeIds: [],
          },
        ],
      },
      memorization: [
        {
          id: 'M1',
          title: 'التعريف',
          body: 'التصديق الجازم.',
          isOfficialConceptual: true,
          hiddenPhrases: ['التصديق'],
        },
      ],
      unitFlashcards: [{ id: 'F1', front: 'سؤال', back: 'جواب' }],
    }

    const understandHtml = renderToStaticMarkup(
      <StudentPreviewPane
        unitId="U01"
        lesson={lessonData}
        review={reviewPreview}
        pillar="understand"
        onPillarChange={() => undefined}
        viewport="mobile"
        onViewportChange={() => undefined}
      />,
    )
    expect(understandHtml).toContain('معاينة حية لتجربة الطالب')
    expect(understandHtml).toContain('هاتف (375px)')
    expect(understandHtml).toContain(VERIFIED_QURAN)
    expect(understandHtml).not.toContain(BANK_ONLY_TEXT)
    expect(understandHtml).toContain('منهجية الفهم وقواعد الإجابة')
    expect(understandHtml).toContain('@container')
    expect(understandHtml).toContain('@4xl:grid-cols-[minmax(14rem,1fr)_minmax(0,720px)]')
    expect(understandHtml).toContain('hidden @4xl:block')
    expect(understandHtml).toContain('@4xl:hidden')
    expect(understandHtml).not.toContain('lg:grid-cols-[minmax(14rem,1fr)_minmax(0,720px)]')

    const memorizeHtml = renderToStaticMarkup(
      <StudentPreviewPane
        unitId="U01"
        lesson={lessonData}
        review={reviewPreview}
        pillar="memorize"
        onPillarChange={() => undefined}
        viewport="desktop"
        onViewportChange={() => undefined}
      />,
    )
    expect(memorizeHtml).toContain('2. احفظ — التثبيت والاسترجاع')
    expect(memorizeHtml).toContain('ملخص الحفظ')
    expect(memorizeHtml).toContain('الخريطة الذهنية')
    expect(memorizeHtml).toContain('بطاقات المراجعة')
    expect(memorizeHtml).toContain('معاينة 3. تدرب')
    expect(memorizeHtml).toContain('معاينة 4. أجب بمنهجية')

    const practicePreviewHtml = renderToStaticMarkup(
      <StudentPreviewPane
        unitId="U01"
        lesson={lessonData}
        review={reviewPreview}
        practicePreview={[
          {
            id: 'P1',
            selectionMode: 'word_bank',
            prompt: 'أتمم تعريف العقيدة:',
            sourceText: null,
            choices: [],
            correctChoiceIds: [],
            modelAnswer: '',
            explanation: 'التعريف اللغوي هو الشد والربط.',
            interactionData: {
              mode: 'word_bank',
              blanksCount: 2,
              bank: ['الشد', 'الربط'],
              template: 'العقيدة لغة من ____ و____.',
            },
            answerSpec: { blanks: ['الشد', 'الربط'] },
          },
        ]}
        pillar="practice"
        onPillarChange={() => undefined}
        viewport="mobile"
        onViewportChange={() => undefined}
      />,
    )
    expect(practicePreviewHtml).toContain('3. تدرب — معاينة الطالب (1/1)')
    expect(practicePreviewHtml).toContain('أتمم تعريف العقيدة:')

    const examPreviewHtml = renderToStaticMarkup(
      <StudentPreviewPane
        unitId="U01"
        lesson={lessonData}
        review={reviewPreview}
        examPreview={[
          {
            id: 'E1',
            kind: 'bac',
            year: 2024,
            topic: 'الموضوع الأول',
            passage: null,
            prompt: 'انطلاقاً من النص:',
            methodologyTip: 'استخرج الحكم بلفظه الشرعي الدقيق.',
            sourceText: null,
            subQuestions: [
              {
                id: 'S1',
                label: 'أ',
                commandVerb: 'استخرج',
                prompt: 'استخرج حكماً شرعياً.',
                modelAnswer: 'تحريم الشرك.',
                criteria: ['صياغة الحكم', 'الربط بالنص'],
              },
            ],
          },
        ]}
        pillar="exam"
        onPillarChange={() => undefined}
        viewport="desktop"
        onViewportChange={() => undefined}
      />,
    )
    expect(examPreviewHtml).toContain('4. أجب بمنهجية — معاينة الطالب (1/1)')
    expect(examPreviewHtml).toContain('مساحة الإجابة الموحّدة للطالب')
    expect(examPreviewHtml).toContain('استخرج حكماً شرعياً.')
  })

  it('renders ReviewMindmapEditor with leaf warning badges and PracticeForm 8 modes', () => {
    const mindmapHtml = renderToStaticMarkup(
      <ReviewMindmapEditor
        unitTitle="العقيدة"
        mindmap={{ id: 'MM1', title: 'خريطة', root_title: 'العقيدة' }}
        mindmapNodes={[
          {
            id: 'N1',
            parent_id: null,
            title: 'تعريف العقيدة',
            summary_content: 'شرح تفاعلي من الملخص',
            position: 0,
          },
          {
            id: 'N2',
            parent_id: 'N1',
            title: 'فرع ناقص',
            summary_content: null,
            memorization_id: null,
            node_ids: [],
            position: 1,
          },
        ]}
        memorization={[]}
        busy={false}
        focusNodeId={null}
        onSaveMeta={async () => true}
        onSaveNode={async () => 'N1'}
        onDeleteNode={async () => true}
      />,
    )
    expect(mindmapHtml).toContain('تعريف العقيدة')
    expect(mindmapHtml).toContain('محتوى تفاعلي جاهز')
    expect(mindmapHtml).toContain('فرع نهائي بلا ملخص')
    expect(mindmapHtml).toContain('معاينة تجربة الطالب للخريطة')

    const practiceHtml = renderToStaticMarkup(
      <PracticeForm
        values={{
          kind: 'practice',
          selectionMode: 'fill_blank',
          prompt: 'من أركان الإيمان الإيمان بـ ____.',
          modelAnswer: 'القدر خيره وشره | القدر',
          difficulty: 2,
          position: 0,
          status: 'draft',
          choices: [],
          correctChoiceIds: [],
          selfCheckCriteria: [],
          explanation: 'التوضيح',
          primaryNodeId: null,
          skill: null,
          source: null,
          countsForMastery: true,
        }}
        setValues={() => undefined}
      />,
    )
    expect(practiceHtml).toContain('أكمل الفراغ (كتابة)')
    expect(practiceHtml).toContain('القدر خيره وشره | القدر')
    expect(practiceHtml).toContain('اختيار كل ما هو صحيح')
    expect(practiceHtml).toContain('صواب أم خطأ')
    expect(practiceHtml).toContain('أكمل الفراغات (بنك الكلمات)')
    expect(practiceHtml).toContain('التصنيف والفرز')
    expect(practiceHtml).toContain('الربط والمطابقة')
  })

  it('renders ExamWysiwygTab self_check_criteria + تنبيه منهجي, AuthoringMethodologyBar, and 4-pillar CoverageBoardTable', () => {
    const examHtml = renderToStaticMarkup(
      <ExamWysiwygTab
        examQuestions={[
          {
            id: 'EX1',
            kind: 'bac',
            year: 2024,
            topic: 'الموضوع الأول',
            prompt: 'أجب عما يلي:',
            methodology_tip: 'تجنب نسخ الآية فقط.',
            status: 'published',
          },
        ]}
        examSubQuestions={[
          {
            id: 'SUB1',
            question_id: 'EX1',
            label: '1',
            command_verb: 'استخرج',
            prompt: 'استخرج فائدة.',
          },
        ]}
        modelAnswers={[
          {
            sub_question_id: 'SUB1',
            model_answer: 'بيان أهمية التوحيد.',
            self_check_criteria: ['فعل اسمي مناسب', 'دقة المعنى'],
          },
        ]}
        texts={[]}
        busy={false}
        focusItemId={null}
        onSave={async () => 'EX1'}
        onDelete={async () => true}
      />,
    )
    expect(examHtml).toContain('تنبيه منهجي:')
    expect(examHtml).toContain('تجنب نسخ الآية فقط.')
    expect(examHtml).toContain('فعل اسمي مناسب')
    expect(examHtml).toContain('دقة المعنى')
    expect(examHtml).not.toContain('نصيحة التصحيح')

    const barHtml = renderToStaticMarkup(
      <AuthoringMethodologyBar
        unit={{
          id: 'U01',
          title_ar: 'العقيدة',
          subtitle_ar: null,
          video_url: null,
          is_free: true,
          status: 'published',
          position: 1,
        }}
        payload={{
          nodes: [{ id: 'N1', title: 'التوحيد' }],
          sections: [],
          blocks: [],
          memorization: [],
          flashcards: [],
          practice: [],
          examQuestions: [],
          texts: [],
          tables: [],
          distinctionTables: [],
          rules: [],
          benefits: [],
          choices: [],
          answerKeys: [],
          examSubQuestions: [],
          modelAnswers: [],
          mindmap: null,
          mindmapNodes: [],
          revisions: [],
        }}
        onNavigatePillar={() => undefined}
      />,
    )
    expect(barHtml).toContain('1. افهم — البناء والشرح')
    expect(barHtml).toContain('2. احفظ — الملخص والخريطة')
    expect(barHtml).toContain('3. تدرب — التفاعلي')
    expect(barHtml).toContain('4. أجب بمنهجية — البكالوريا')
    expect(barHtml).toContain('جودة المحتوى')

    const board = parseCoverageBoard({
      units: [
        {
          id: 'U01',
          title: 'العقيدة',
          status: 'published',
          isFree: true,
          sections: [],
        },
      ],
      summaryCounts: {},
      methodologyFrameworks: [],
    })
    const coverageHtml = renderToStaticMarkup(<CoverageBoardTable rows={buildUnitRows(board)} />)
    expect(coverageHtml).toContain('1. افهم (الدرس)')
    expect(coverageHtml).toContain('4. أجب بمنهجية')
    expect(coverageHtml).toContain('min-w-[1000px]')
    expect(coverageHtml).toContain('min-w-[230px] py-3 ps-3 pe-2">فجوات المرجع والمنهجية')
    expect(coverageHtml).toContain('min-w-[105px] px-2 py-3">1. افهم (الدرس)')
    expect(coverageHtml).not.toContain('أسترجع')
    expect(coverageHtml).not.toContain('أتقن')
    expect(SUMMARY_LABELS.nodesWithoutSection).toBe('عُقد معرفية بلا محور')
    expect(SUMMARY_LABELS.examSubsUnlinked).toBe('فروع امتحان غير مربوطة بالمرجع العلمي')
    expect(SUMMARY_LABELS.practiceUnlinked).not.toContain('تقسيم')
  })

  it('renders hide/show buttons alongside delete icon buttons and keeps summary visible when hidden in lesson', () => {
    const sections = [
      { id: 'S1', title: 'أولاً: تعريف العقيدة', intro: null, status: 'archived', position: 0 },
    ]
    const blocks = [
      {
        id: 'B1',
        section_id: 'S1',
        kind: 'narrative',
        body: 'فقرة شرح في قسم مخفي.',
        status: 'published',
        position: 0,
      },
      {
        id: 'B2',
        section_id: null,
        kind: 'methodology',
        body: 'تنبيه منهجي في الشرح.',
        status: 'archived',
        position: 1,
      },
    ]
    const memorization = [
      {
        id: 'M1',
        title: 'تعريف العقيدة',
        body: 'التصديق الجازم بوجود الله.',
        is_official_conceptual: true,
        show_in_lesson: false,
        show_in_memorize: true,
        hidden_phrases: ['التصديق الجازم'],
        status: 'published',
        position: 0,
      },
    ]

    const lessonHtml = renderToStaticMarkup(
      <DraftContext.Provider
        value={{ drafts: new Map(), write: () => undefined, expectedUpdatedAt: () => null }}
      >
        <LessonWysiwygTab
          unit={{ id: 'U01', title_ar: 'العقيدة الإسلامية' }}
          sections={sections}
          blocks={blocks}
          memorization={memorization}
          tables={[]}
          distinctionTables={[]}
          texts={[
            {
              id: 'T1',
              kind: 'athar',
              body: BANK_ONLY_TEXT,
              reference: 'مرجع تجريبي',
              status: 'published',
              position: 0,
            },
          ]}
          rules={[
            { id: 'R1', title: 'حكم', body: 'وجوب الإخلاص.', status: 'published', position: 0 },
          ]}
          benefits={[]}
          busy={false}
          focusTarget={null}
          onSave={async () => 'B1'}
          onDelete={async () => true}
          onToggleVisibility={async () => true}
        />
      </DraftContext.Provider>,
    )
    expect(lessonHtml).toContain('إظهار القسم')
    expect(lessonHtml).toContain('حذف القسم')
    expect(lessonHtml).toContain('قسم مخفي عن الطالب')
    expect(lessonHtml).toContain('إخفاء عن الطالب')
    expect(lessonHtml).toContain('حذف')
    expect(lessonHtml).toContain('إدارة القسم')
    expect(lessonHtml).toContain('بنك النصوص والشواهد')
    expect(lessonHtml).toContain(BANK_ONLY_TEXT)
    expect(lessonHtml).toContain('لا تظهر هذه العناصر في فهرس شرح «افهم»')

    const synthesisHtml = renderToStaticMarkup(
      <DraftContext.Provider
        value={{ drafts: new Map(), write: () => undefined, expectedUpdatedAt: () => null }}
      >
        <LessonWysiwygTab
          unit={{ id: 'U01', title_ar: 'العقيدة الإسلامية' }}
          sections={[]}
          blocks={[]}
          memorization={memorization}
          tables={[]}
          distinctionTables={[]}
          texts={[]}
          rules={[
            { id: 'R1', title: 'حكم', body: 'وجوب الإخلاص.', status: 'published', position: 0 },
          ]}
          benefits={[]}
          busy={false}
          focusTarget={null}
          onSave={async () => 'M1'}
          onDelete={async () => true}
          onToggleVisibility={async () => true}
        />
      </DraftContext.Provider>,
    )
    expect(synthesisHtml).toContain('مخفي في الشرح · ظاهر في الملخص')
    expect(synthesisHtml).toContain('إظهار في الشرح')
    expect(synthesisHtml).toContain('إخفاء عن الطالب')
    expect(synthesisHtml).toContain('حذف')

    const reviewHtml = renderToStaticMarkup(
      <ReviewWysiwygTab
        unitTitle="العقيدة الإسلامية"
        sections={sections}
        mindmap={{ id: 'MM1', title: 'خريطة', root_title: 'العقيدة' }}
        mindmapNodes={[]}
        memorization={memorization}
        flashcards={[]}
        busy={false}
        focusTarget={null}
        onSaveMeta={async () => true}
        onSave={async () => 'M1'}
        onDelete={async () => true}
        onToggleVisibility={async () => true}
      />,
    )
    expect(reviewHtml).toContain('إخفاء من الملخص')
    expect(reviewHtml).not.toContain('إظهار في الملخص')
    expect(reviewHtml).not.toContain('مخفي في الملخص')

    const practiceTabHtml = renderToStaticMarkup(
      <PracticeWysiwygTab
        practice={[
          {
            id: 'P1',
            kind: 'practice',
            selection_mode: 'single',
            prompt: 'سؤال تجريبي؟',
            status: 'published',
            position: 0,
          },
        ]}
        choices={[
          { practice_id: 'P1', choice_id: 'a', body: 'خيار 1', position: 0 },
          { practice_id: 'P1', choice_id: 'b', body: 'خيار 2', position: 1 },
        ]}
        answerKeys={[{ practice_id: 'P1', correct_choice_ids: ['a'], explanation: 'توضيح' }]}
        texts={[]}
        busy={false}
        focusItemId={null}
        onSave={async () => 'P1'}
        onToggleVisibility={async () => true}
        onDelete={async () => true}
      />,
    )
    expect(practiceTabHtml).toContain('إخفاء السؤال')
    expect(practiceTabHtml).toContain('حذف السؤال')

    const examTabHtml = renderToStaticMarkup(
      <ExamWysiwygTab
        examQuestions={[
          {
            id: 'EX1',
            kind: 'bac',
            year: 2024,
            prompt: 'سؤال امتحان؟',
            methodology_tip: 'تنبيه',
            status: 'archived',
            position: 0,
          },
        ]}
        examSubQuestions={[]}
        modelAnswers={[]}
        texts={[]}
        busy={false}
        focusItemId={null}
        onSave={async () => 'EX1'}
        onToggleVisibility={async () => true}
        onDelete={async () => true}
      />,
    )
    expect(examTabHtml).toContain('مخفي عن الطالب')
    expect(examTabHtml).toContain('إظهار السؤال')
    expect(examTabHtml).toContain('حذف السؤال')

    const unitHeader = {
      id: 'U01',
      title_ar: 'العقيدة الإسلامية',
      subtitle_ar: null,
      is_free: true,
      status: 'published',
      position: 1,
    }
    const lessonPreview = buildPreviewLesson(unitHeader, sections, {
      blocks,
      memorization,
      tables: [],
      distinctionTables: [],
      texts: [],
      rules: [],
      benefits: [],
    })

    const reviewPreview = buildPreviewReview(unitHeader, {
      memorization,
      mindmap: { id: 'MM1', title: 'خريطة', root_title: 'العقيدة' },
      mindmapNodes: [
        {
          id: 'N1',
          parent_id: null,
          title: 'ظاهر',
          summary_content: 'ملخص',
          status: 'published',
          position: 0,
        },
        {
          id: 'N2',
          parent_id: null,
          title: 'مخفي',
          summary_content: 'ملخص',
          status: 'archived',
          position: 1,
        },
      ],
      flashcards: [{ id: 'F1', front: 'س', back: 'ج', status: 'published', position: 0 }],
    })

    expect(lessonPreview.sections).toHaveLength(0)
    expect(lessonPreview.blocks).toHaveLength(0)
    expect(lessonPreview.memorization).toHaveLength(0)
    expect(reviewPreview.memorization).toHaveLength(1)
    expect(reviewPreview.mindmap?.nodes.map((n) => n.id)).toEqual(['N1'])
    expect(reviewPreview.unitFlashcards).toHaveLength(1)
  })

  it('renders and manages student-visible lesson rules, benefits, and distinction rules in section elements', () => {
    const html = renderToStaticMarkup(
      <DraftContext.Provider
        value={{ drafts: new Map(), write: () => undefined, expectedUpdatedAt: () => null }}
      >
        <LessonWysiwygTab
          unit={{ id: 'U01', title_ar: 'العقيدة الإسلامية' }}
          sections={[
            {
              id: 'S1',
              title: 'رابعة: القواعد المنهجية',
              intro: null,
              status: 'published',
              position: 0,
            },
          ]}
          blocks={[
            {
              id: 'B1',
              section_id: 'S1',
              kind: 'methodology',
              body: 'ضوابط سلامة الصياغة.',
              status: 'published',
              position: 0,
            },
          ]}
          memorization={[]}
          tables={[]}
          distinctionTables={[
            {
              id: 'DT1',
              section_id: 'S1',
              title: 'جدول التمييز',
              columns: ['الحالة', 'الحكم'],
              rows: [{ col_1: 'الأثر', col_2: 'اكتب الشاهد' }],
              golden_rule: 'ميّز موضع الاستدلال قبل الإجابة.',
              status: 'published',
              position: 0,
            },
          ]}
          texts={[]}
          rules={[
            {
              id: 'R1',
              title: 'قاعدة التمييز',
              body: 'لا تخلط بين موضع الشاهد والاستنتاج.',
              status: 'published',
              position: 0,
            },
          ]}
          benefits={[
            {
              id: 'F1',
              title: 'فائدة منهجية',
              body: 'اكتب الإجابة بعبارة دقيقة.',
              status: 'published',
              position: 0,
            },
          ]}
          busy={false}
          focusTarget={null}
          onSave={async () => 'saved'}
          onDelete={async () => true}
          onToggleVisibility={async () => true}
        />
      </DraftContext.Provider>,
    )

    expect(html).toContain('أحكام وفوائد مستنبطة')
    expect(html).toContain('قواعد وإضاءات منهجية للإجابة')
    expect(html).toContain('قاعدة التمييز')
    expect(html).toContain('لا تخلط بين موضع الشاهد والاستنتاج.')
    expect(html).toContain('فائدة منهجية')
    expect(html).toContain('اكتب الإجابة بعبارة دقيقة.')
    expect(html).toContain('ميّز موضع الاستدلال قبل الإجابة.')
    expect(html).toContain('+ قاعدة / حكم')
    expect(html).toContain('+ فائدة')
  })
})
