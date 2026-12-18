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

import { computeUnitPillarProgress } from '../logic/pillar-progress'
import { Attribution } from './Attribution'
import { InteractiveMindmap } from './InteractiveMindmap'
import { CategorizationQuestion } from './interactive/CategorizationQuestion'
import { MatchingQuestion } from './interactive/MatchingQuestion'
import { WordBankQuestion } from './interactive/WordBankQuestion'
import { LessonReader } from './LessonReader'
import { ScripturalSourceCard } from './lesson/BookSegments'
import { MemorizationDeck } from './MemorizationDeck'
import { PracticeStartCard } from './PracticeStartCard'
import { QuestionAnalysisCard } from './QuestionAnalysisCard'
import { ReviewPanel } from './ReviewPanel'
import { ReviewSettingsCard } from './ReviewSettingsCard'
import { UnitCelebrationCard } from './UnitCelebrationCard'
import { UnitFlashcardsBoard } from './UnitFlashcardsBoard'
import { UnitSingleCardDeck } from './UnitSingleCardDeck'

const VERIFIED_QURAN = '﴿وَمَا خَلَقْتُ الْجِنَّ وَالإِنسَ إِلَّا لِيَعْبُدُونِ﴾'

describe('4-pillar student UI rendering', () => {
  it('renders Pillar 1 (افهم) with video lesson, methodology rules, clean tables, and zero DOCX cover noise', () => {
    const html = renderToStaticMarkup(
      <LessonReader
        data={{
          unitId: 'U01',
          unitTitle: 'العقيدة الإسلامية وأثرها على الفرد والمجتمع',
          scope: 'test:U01',
          officialUnitNumbers: [1],
          objective: 'فهم حقيقة العقيدة وآثارها',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          sections: [{ id: 'U01-SEC-01', title: 'أولاً: مفهوم العقيدة', intro: null }],
          blocks: [
            {
              id: 'U01-INTRO',
              sectionId: null,
              kind: 'introduction',
              body: 'المستوى: السنة الثالثة ثانوي\nالأستاذ: فلان',
              emphasis: [],
            },
            {
              id: 'U01-BLK-EX',
              sectionId: 'U01-SEC-01',
              kind: 'narrative',
              body: `الدليل الشرعي: ${VERIFIED_QURAN}`,
              emphasis: [],
            },
            {
              id: 'U01-BLK-METH',
              sectionId: 'U01-SEC-01',
              kind: 'methodology',
              body: 'عند سؤال الاستخراج من النص الشرعي: حدّد الشاهد بدقة ثم بيّن وجه الدلالة.',
              emphasis: [],
            },
          ],
          memorization: [],
          tables: [
            {
              id: 'U01-TBL-01',
              sectionId: 'U01-SEC-01',
              tableType: 'structured_content',
              title: 'جدول بدون عنوان',
              header: ['الأثر على الفرد', 'الشرح التوضيحي'],
              rows: [['الطمأنينة', 'استقرار النفس بالإيمان']],
              isComparison: false,
            },
          ],
          distinctionTables: [],
          texts: [
            {
              id: 'U01-TXT-01',
              kind: 'quran',
              body: VERIFIED_QURAN,
              reference: '[الذاريات: 56]',
              surah: 'الذاريات',
              ayah: '56',
            },
          ],
          rules: [],
          benefits: [],
          readingCompletedAt: null,
          completedSectionIds: [],
          lastItemId: null,
        }}
        completing={false}
        onCompleteReading={async () => undefined}
        onCompleteSection={async () => true}
        onTouchSection={() => undefined}
      />,
    )

    expect(html).toContain('1. افهم — الشرح المفصل والمنهجية')
    expect(html).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    expect(html).toContain('منهجية الفهم وقواعد الإجابة')
    expect(html).toContain(VERIFIED_QURAN)
    expect(html).toContain('class="quran-inline"')
    expect(html).not.toContain('الأستاذ: فلان')
    expect(html).not.toContain('جدول بدون عنوان')
    expect(html).toContain('الأثر على الفرد ← الشرح التوضيحي')

    const standaloneCardHtml = renderToStaticMarkup(
      <ScripturalSourceCard
        source={{
          kind: 'quran',
          body: VERIFIED_QURAN,
          reference: '[الذاريات: 56]',
          surah: 'الذاريات',
          ayah: '56',
        }}
      />,
    )
    expect(standaloneCardHtml).toContain('class="quran-text"')
  })

  it('renders Pillar 2 (احفظ) with 3 explicit sub-tabs and official conceptual cloze deck', () => {
    const html = renderToStaticMarkup(
      <ReviewPanel
        unitId="U01"
        memorization={[
          {
            id: 'U01-M01',
            title: 'تعريف العقيدة اصطلاحًا',
            body: 'التصديق الجازم بوجود الله وملائكته وكتبه ورسله واليوم الآخر والقدر.',
            isOfficialConceptual: true,
            hiddenPhrases: ['التصديق الجازم'],
          },
          {
            id: 'U01-M02',
            title: 'ملاحظة إضافية غير مقررة للحفظ',
            body: 'محتوى غير مفاهيمي مستثنى.',
            isOfficialConceptual: false,
            hiddenPhrases: [],
          },
        ]}
        summaryTables={[
          {
            id: 'U01-TBL-MEM',
            sectionId: null,
            tableType: 'memorization_summary',
            title: 'مخطط الحفظ السريع',
            header: ['العنصر', 'الخلاصة'],
            rows: [['الإخلاص', 'إفراد الله بالعبادة']],
            isComparison: false,
          },
        ]}
        mindmap={{
          title: 'خريطة العقيدة',
          rootTitle: 'العقيدة الإسلامية',
          nodes: [
            {
              id: 'N1',
              parentId: null,
              title: 'أركان الإيمان',
              summaryContent: 'الإيمان بالله وملائكته وكتبه ورسله واليوم الآخر والقدر خيره وشره.',
              memorizationId: null,
              nodeIds: [],
            },
          ],
        }}
        unitFlashcards={[
          { id: 'C1', front: 'ما معنى العقيدة لغة؟', back: 'من العقد وهو الربط والشد بقوة.' },
          { id: 'C2', front: 'ما أثر العقيدة في الفرد؟', back: 'تُعرّف الإنسان على ذاته ومصيره.' },
        ]}
      />,
    )

    expect(html).toContain('role="tablist"')
    expect(html).toContain('ملخص الحفظ')
    expect(html).toContain('المخطط الشجري')
    expect(html).toContain('بطاقات المراجعة')
    expect(html).toContain('تعريف العقيدة اصطلاحًا')
    expect(html).toContain('مخطط الحفظ السريع')
    expect(html).toContain('إفراد الله بالعبادة')
    expect(html).toContain('[ ...... اضغط لاسترجاع العبارة ]')
    expect(html).not.toContain('محتوى غير مفاهيمي مستثنى.')

    const flashTabHtml = renderToStaticMarkup(
      <ReviewPanel
        unitId="U01"
        memorization={[]}
        mindmap={null}
        unitFlashcards={[
          { id: 'C1', front: 'ما معنى العقيدة لغة؟', back: 'من العقد وهو الربط والشد بقوة.' },
          { id: 'C2', front: 'ما أثر العقيدة في الفرد؟', back: 'تُعرّف الإنسان على ذاته ومصيره.' },
        ]}
      />,
    )
    expect(flashTabHtml).toContain('عرض كل البطاقات (2)')
    expect(flashTabHtml).toContain('جاهز للاختبار؟ انتقل إلى تدرب ←')
  })

  it('keeps content provenance and verification diagnostics out of student question UI', () => {
    const attributionHtml = renderToStaticMarkup(<Attribution format="extraction" />)
    expect(attributionHtml).toContain('تحليل السندات')
    expect(attributionHtml).not.toContain('الأصل غير موثّق')
    expect(attributionHtml).not.toContain('عرض مرجع المحتوى')

    const analysisHtml = renderToStaticMarkup(
      <QuestionAnalysisCard
        item={{
          ordinal: 0,
          itemId: 'practice-1',
          itemType: 'practice',
          sectionId: null,
          stage: 'answer',
          guidance: 'guided',
          answered: false,
          outcome: 'pending',
          practice: {
            kind: 'comprehension',
            skill: null,
            prompt: 'ما المقصود بالعقيدة؟',
            selectionMode: 'single',
            difficulty: 1,
            source: null,
            textId: null,
            choices: [],
            sourceText: null,
            interactionData: null,
          },
          exam: null,
          methodologySteps: [],
          references: [
            {
              id: 'node-1',
              title: 'العقيدة',
              coreSummary: 'الإيمان الجازم بالله تعالى.',
              classification: 'conceptual_element',
              approvalStatus: 'needs_verification',
              officialElements: [
                {
                  label: 'الملائكة',
                  detail: null,
                  verification: 'الأصل غير موثّق',
                },
              ],
            },
          ],
          feedback: null,
        }}
        revealed={null}
      />,
    )
    expect(analysisHtml).toContain('الإيمان الجازم بالله تعالى.')
    expect(analysisHtml).not.toContain('لا أمر محدد بعد')
    expect(analysisHtml).not.toContain('عنصر مفاهيمي')
    expect(analysisHtml).not.toContain('الأصل غير موثّق')
    expect(analysisHtml).not.toContain('قيد التحقّق')
  })

  it('renders the interactive tree without misleading zoom controls and with an active node summary', () => {
    const html = renderToStaticMarkup(
      <InteractiveMindmap
        title="خريطة وسائل القرآن"
        rootTitle="وسائل تثبيت العقيدة"
        nodes={[
          {
            id: 'M1',
            parentId: null,
            title: 'التذكير بمراقبة الله وقدرته',
            summaryContent: 'يُذكّر القرآن بعظمة الخالق وعلمه المحيط بكل شيء.',
            memorizationId: null,
            nodeIds: [],
          },
          {
            id: 'M2',
            parentId: 'M1',
            title: 'الأثر النفسي',
            summaryContent: 'يولّد الخشية والالتزام بالسلوك السليم.',
            memorizationId: null,
            nodeIds: [],
          },
        ]}
      />,
    )

    expect(html).toContain('توسيع كل الفروع')
    expect(html).not.toContain('100%')
    expect(html).not.toContain('تكبير الخريطة')
    expect(html).toContain('التذكير بمراقبة الله وقدرته')
    expect(html).toContain('يُذكّر القرآن بعظمة الخالق وعلمه المحيط بكل شيء.')
    expect(html).not.toContain('يحتوي على شرح من الملخص')
  })

  it('renders MemorizationDeck whole-card + cloze controls, UnitSingleCardDeck, and UnitFlashcardsBoard for unit cards only', () => {
    const deckHtml = renderToStaticMarkup(
      <MemorizationDeck
        items={[
          {
            id: 'M1',
            title: 'تعريف',
            body: 'حفظ الدين هو أساس المقاصد.',
            isOfficialConceptual: true,
            hiddenPhrases: ['حفظ الدين'],
          },
        ]}
      />,
    )
    expect(deckHtml).toContain('تغطية العنصر للتسميع')
    expect(deckHtml).not.toContain('تغطية كل البطاقات للتسميع')
    expect(deckHtml).not.toContain('عنصر مفاهيمي 1')
    expect(deckHtml).toContain('[ ...... اضغط لاسترجاع العبارة ]')

    const singleDeckHtml = renderToStaticMarkup(
      <UnitSingleCardDeck
        unitId="U01"
        resumeCardId="U01-C2"
        cards={[
          { id: 'U01-C1', front: 'السؤال الأول في الوحدة', back: 'الجواب الأول' },
          { id: 'U01-C2', front: 'السؤال الثاني في الوحدة', back: 'الجواب الثاني' },
        ]}
      />,
    )
    expect(singleDeckHtml).toContain('بطاقة رقم 2 من 2')
    expect(singleDeckHtml).toContain('السؤال الثاني في الوحدة')
    expect(singleDeckHtml).toContain('جاهز للاختبار؟ انتقل إلى تدرب ←')
    expect(singleDeckHtml).toContain('إنهاء البطاقات')

    const cardsHtml = renderToStaticMarkup(
      <UnitFlashcardsBoard
        cards={[
          { id: 'U01-C1', front: 'السؤال الأول في الوحدة', back: 'الجواب الأول' },
          { id: 'U01-C2', front: 'السؤال الثاني في الوحدة', back: 'الجواب الثاني' },
        ]}
      />,
    )
    expect(cardsHtml).toContain('كل بطاقات هذه الوحدة (2 بطاقة)')
    expect(cardsHtml).toContain('السؤال الأول في الوحدة')
    expect(cardsHtml).toContain('السؤال الثاني في الوحدة')
    expect(cardsHtml).toContain('اكشف الجواب')
  })

  it('renders PracticeStartCard, zero-typing interactive question widgets, and UnitCelebrationCard', () => {
    const startHtml = renderToStaticMarkup(
      <PracticeStartCard
        unitTitle="العقيدة الإسلامية"
        summary={{
          publishedQuestions: 12,
          wrongCount: 3,
          lastScore: { correct: 9, total: 12, pct: 75 },
          activeSession: { sessionId: 's1', cursor: 4, total: 12 },
        }}
        busy={false}
        errorText={null}
        onStart={() => undefined}
        onRetryWrong={() => undefined}
      />,
    )
    expect(startHtml).toContain('12 سؤال')
    expect(startHtml).toContain('9/12 (75%)')
    expect(startHtml).toContain('متابعة التمرين (السؤال 5 من 12)')
    expect(startHtml).toContain('أعد الأخطاء فقط (3)')

    const wbHtml = renderToStaticMarkup(
      <WordBankQuestion
        interaction={{
          mode: 'word_bank',
          blanksCount: 2,
          bank: ['الشد', 'الربط', 'التفريط'],
          template: 'العقيدة لغة من ____ و____.',
        }}
        rawAnswer=""
        disabled={false}
        onChange={() => undefined}
      />,
    )
    expect(wbHtml).toContain('اضغط على الكلمة المناسبة من البنك')
    expect(wbHtml).toContain('(1) اختر كلمة')

    const catHtml = renderToStaticMarkup(
      <CategorizationQuestion
        interaction={{
          mode: 'categorization',
          categories: [
            { id: 'c1', label: 'ضروريات' },
            { id: 'c2', label: 'حاجيات' },
          ],
          items: [
            { id: 'i1', text: 'حفظ الدين' },
            { id: 'i2', text: 'الترخص في السفر' },
          ],
        }}
        rawAnswer=""
        disabled={false}
        onChange={() => undefined}
      />,
    )
    expect(catHtml).toContain('عبارات بانتظار التصنيف (2)')
    expect(catHtml).toContain('ضروريات')
    expect(catHtml).toContain('حاجيات')

    const matchHtml = renderToStaticMarkup(
      <MatchingQuestion
        interaction={{
          mode: 'matching',
          left: [{ id: 'l1', text: 'التذكير بمراقبة الله' }],
          right: [{ id: 'r1', text: 'تنمية خشية الله' }],
        }}
        rawAnswer=""
        disabled={false}
        onChange={() => undefined}
      />,
    )
    expect(matchHtml).toContain('القائمة الأولى')
    expect(matchHtml).toContain('التذكير بمراقبة الله')
    expect(matchHtml).toContain('تنمية خشية الله')

    const progress = computeUnitPillarProgress({
      sectionsTotal: 3,
      sectionsCompleted: 3,
      readingDone: true,
      flashcardsTotal: 4,
      flashcardsReviewed: 4,
      flashcardsDue: 0,
      practiceTotal: 10,
      practiceAttemptedUnique: 10,
      practiceCorrectUnique: 9,
      examTotal: 2,
      examAttemptedUnique: 2,
      examPreciseUnique: 2,
    })
    const celebrationHtml = renderToStaticMarkup(
      <UnitCelebrationCard
        unitTitle="الوحدة الأولى: العقيدة الإسلامية"
        progress={progress}
        nextUnit={{ id: 'U02', titleAr: 'موقف القرآن من العقل', hasAccess: true }}
      />,
    )
    expect(celebrationHtml).toContain('أتممت «الوحدة الأولى: العقيدة الإسلامية» بنسبة إتقان')
    expect(celebrationHtml).toContain('موقف القرآن من العقل')
  })

  it('renders bounded FSRS daily review settings presets and numeric controls', () => {
    const html = renderToStaticMarkup(
      <ReviewSettingsCard initialDailyNew={12} initialDailyMax={40} />,
    )
    expect(html).toContain('إعدادات التكرار المتباعد (المراجعة العامة)')
    expect(html).toContain('مراجعة خفيفة')
    expect(html).toContain('وتيرة متوازنة (مستحسن)')
    expect(html).toContain('تحضير مكثف للبكالوريا')
    expect(html).toContain('حفظ إعدادات المراجعة')
  })
})
