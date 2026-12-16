import { z } from 'zod'

export const CONTENT_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: 'مسودة',
  in_review: 'قيد المراجعة',
  published: 'منشور',
  archived: 'مؤرشف',
}

export function isStudentVisibleStatus(status: string | null | undefined): boolean {
  return status === 'published'
}

export const UNIT_ARCHETYPES = [
  'conceptual_aqidah',
  'scriptural_analysis',
  'usuli_legislative',
  'applied_fiqh',
] as const
export type UnitArchetype = (typeof UNIT_ARCHETYPES)[number]

export const UNIT_ARCHETYPE_META: Record<
  UnitArchetype,
  { labelAr: string; focusAr: string; guidanceAr: string }
> = {
  conceptual_aqidah: {
    labelAr: 'مفاهيمي / عقدي وقيمي',
    focusAr: 'التعريفات والمقارنة وربط المفهوم بالدليل القرآني',
    guidanceAr:
      'قدّم المعنى اللغوي والاصطلاحي مع شرح مبسط، ثم اربط كل أثر بدليله وكلماته المفتاحية.',
  },
  scriptural_analysis: {
    labelAr: 'تحليل نص شرعي',
    focusAr: 'تفكيك النص الشرعي فقرة فقرة واستخراج الأحكام والفوائد',
    guidanceAr: 'قسّم النص إلى مقاطع مترابطة يلحق كلًا منها بيانه ثم جدول الأحكام والفوائد.',
  },
  usuli_legislative: {
    labelAr: 'أصولي / تشريعي',
    focusAr: 'المراتب والشروط وقواعد الترجيح والتطبيق على النوازل',
    guidanceAr: 'أبرز الأركان والشروط وسلّم الأولويات، ثم انتقل لحالات تطبيقية من الواقع.',
  },
  applied_fiqh: {
    labelAr: 'فقهي / تطبيقي',
    focusAr: 'الشروط والموانع وخطوات الحل المنهجي للمسائل',
    guidanceAr: 'نظّم الأحكام في خطوات إجرائية ومفاتيح جامعة، ثم اختبرها بتمارين وحالات متدرجة.',
  },
}

const ARCHETYPE_BY_UNIT: Record<string, UnitArchetype> = {
  U01: 'conceptual_aqidah',
  U02: 'conceptual_aqidah',
  U03: 'usuli_legislative',
  U04: 'conceptual_aqidah',
  U05: 'usuli_legislative',
  U06: 'usuli_legislative',
  U07: 'scriptural_analysis',
  U08: 'scriptural_analysis',
  U09: 'usuli_legislative',
  U10: 'conceptual_aqidah',
  U11: 'applied_fiqh',
  U12: 'applied_fiqh',
  U14: 'applied_fiqh',
  U15: 'applied_fiqh',
  U16: 'scriptural_analysis',
  U17: 'conceptual_aqidah',
  U18: 'conceptual_aqidah',
  U19: 'scriptural_analysis',
}

export function recommendUnitArchetype(unitId: string): UnitArchetype {
  return ARCHETYPE_BY_UNIT[unitId] ?? 'conceptual_aqidah'
}

export const LESSON_STAGE_TYPES = [
  'explore',
  'understand',
  'organize',
  'retain',
  'apply',
  'bac_method',
  'assess',
] as const
export type LessonStageType = (typeof LESSON_STAGE_TYPES)[number]

export const STAGE_DISPLAY_MODES = [
  'guided_cards',
  'accordion',
  'compact_checklist',
  'interactive_focus',
] as const
export type StageDisplayMode = (typeof STAGE_DISPLAY_MODES)[number]

export const STAGE_TYPE_META: Record<
  LessonStageType,
  { titleAr: string; defaultGoalAr: string; defaultDisplayMode: StageDisplayMode }
> = {
  explore: {
    titleAr: 'التهيئة والاستكشاف',
    defaultGoalAr: 'تهيئة الذهن بسؤال محوري وخارطة طريق واضحة للدرس',
    defaultDisplayMode: 'guided_cards',
  },
  understand: {
    titleAr: 'بناء الفهم',
    defaultGoalAr: 'تفكيك المحاور إلى أفكار صغيرة مترابطة مع الأدلة الشرعية ووجه الاستدلال',
    defaultDisplayMode: 'guided_cards',
  },
  organize: {
    titleAr: 'التنظيم والربط',
    defaultGoalAr: 'تجميع الدرس في مقارنات وتصنيفات وخرائط تكشف العلاقات بين الأفكار',
    defaultDisplayMode: 'accordion',
  },
  retain: {
    titleAr: 'التثبيت والحفظ',
    defaultGoalAr: 'تمييز ما يُحفظ نصًا عمّا يُفهم وتثبيته عبر الاسترجاع النشط',
    defaultDisplayMode: 'compact_checklist',
  },
  apply: {
    titleAr: 'التطبيق والتوظيف',
    defaultGoalAr: 'تدرّج من أسئلة الفهم والتعليل إلى تحليل الوضعيات التطبيقية',
    defaultDisplayMode: 'interactive_focus',
  },
  bac_method: {
    titleAr: 'الإجابة المنهجية للبكالوريا',
    defaultGoalAr: 'إتقان صيغ الأسئلة الوزارية والكلمات المفتاحية وتفادي أخطاء التصحيح',
    defaultDisplayMode: 'guided_cards',
  },
  assess: {
    titleAr: 'التقويم والمراجعة',
    defaultGoalAr: 'تحديد نقاط القوة والضعف وتوجيه المراجعة الشخصية',
    defaultDisplayMode: 'interactive_focus',
  },
}

const ARCHETYPE_STAGE_PLANS: Record<UnitArchetype, readonly LessonStageType[]> = {
  conceptual_aqidah: ['explore', 'understand', 'organize', 'retain', 'bac_method'],
  scriptural_analysis: ['explore', 'understand', 'organize', 'retain', 'apply', 'bac_method'],
  usuli_legislative: ['explore', 'understand', 'organize', 'retain', 'apply', 'bac_method'],
  applied_fiqh: ['explore', 'understand', 'organize', 'retain', 'apply', 'bac_method'],
}

export function recommendedStagesForArchetype(archetype: UnitArchetype): Array<{
  stageType: LessonStageType
  title: string
  goal: string
  displayMode: StageDisplayMode
}> {
  return ARCHETYPE_STAGE_PLANS[archetype].map((stageType) => ({
    stageType,
    title: STAGE_TYPE_META[stageType].titleAr,
    goal: STAGE_TYPE_META[stageType].defaultGoalAr,
    displayMode: STAGE_TYPE_META[stageType].defaultDisplayMode,
  }))
}

export const PEDAGOGICAL_FOCUSES = ['memorize', 'understand', 'deduce'] as const
export type PedagogicalFocus = (typeof PEDAGOGICAL_FOCUSES)[number]

export const PEDAGOGICAL_FOCUS_LABELS: Record<PedagogicalFocus, string> = {
  memorize: 'للحفظ المتقن',
  understand: 'للفهم والربط',
  deduce: 'للاستنتاج والتطبيق',
}

export const ORIGIN_SOURCES = [
  'docx_s1',
  'docx_s2',
  'json_sot',
  'editorial_cms',
  'ai_suggested',
] as const
export type OriginSource = (typeof ORIGIN_SOURCES)[number]

export const ORIGIN_SOURCE_LABELS: Record<OriginSource, string> = {
  docx_s1: 'ملف DOCX (القسم الأول)',
  docx_s2: 'ملف DOCX (القسم الثاني)',
  json_sot: 'المصدر الأصلي JSON',
  editorial_cms: 'تحرير الأستاذ في المنصة',
  ai_suggested: 'اقتراح مساعد يحتاج مراجعة',
}

export const CONTENT_RELATION_TYPES = [
  'explains',
  'infers_from',
  'summarizes',
  'contrasts_with',
  'assesses',
  'exemplifies',
  'reinforces',
] as const
export type ContentRelationType = (typeof CONTENT_RELATION_TYPES)[number]

export const RELATION_TYPE_LABELS: Record<ContentRelationType, string> = {
  explains: 'يشرح ويوضّح',
  infers_from: 'يستدل من النص',
  summarizes: 'يلخّص',
  contrasts_with: 'يقارن ويميز بين',
  assesses: 'يقيس بسؤال/اختبار',
  exemplifies: 'يمثّل لـ',
  reinforces: 'يثبّت بالاسترجاع',
}

export const LESSON_ELEMENT_TYPES = [
  'starter',
  'concept_definition',
  'explanation',
  'scriptural_evidence',
  'example',
  'comparison',
  'classification',
  'ruling_benefit',
  'summary',
  'keywords_cue',
  'recall_check',
  'applied_exercise',
  'bac_methodology',
] as const
export type LessonElementType = (typeof LESSON_ELEMENT_TYPES)[number]

export type ElementTypeDescriptor = {
  type: LessonElementType
  labelAr: string
  shortHintAr: string
  defaultStage: LessonStageType
  defaultFocus: PedagogicalFocus
  legacyKind: 'introduction' | 'narrative' | 'memorization' | 'methodology'
}

export const ELEMENT_TYPE_META: Record<LessonElementType, ElementTypeDescriptor> = {
  starter: {
    type: 'starter',
    labelAr: 'سؤال انطلاق / تمهيد',
    shortHintAr: 'تقديم الإشكال أو خارطة الطريق في نقطتين',
    defaultStage: 'explore',
    defaultFocus: 'understand',
    legacyKind: 'introduction',
  },
  concept_definition: {
    type: 'concept_definition',
    labelAr: 'مفهوم وتعريف',
    shortHintAr: 'المعنى اللغوي والاصطلاحي مع تبسيط الطالب',
    defaultStage: 'understand',
    defaultFocus: 'memorize',
    legacyKind: 'narrative',
  },
  explanation: {
    type: 'explanation',
    labelAr: 'شرح وتحليل',
    shortHintAr: 'فكرة مركزة مع شرح مبسط ومثال مقرب',
    defaultStage: 'understand',
    defaultFocus: 'understand',
    legacyKind: 'narrative',
  },
  scriptural_evidence: {
    type: 'scriptural_evidence',
    labelAr: 'دليل شرعي ووجه الاستدلال',
    shortHintAr: 'نص قرآني أو نبوي محفوظ الضبط مع وجه الاستدلال',
    defaultStage: 'understand',
    defaultFocus: 'memorize',
    legacyKind: 'narrative',
  },
  example: {
    type: 'example',
    labelAr: 'مثال توضيحي أو واقعي',
    shortHintAr: 'ربط القاعدة أو المفهوم بحالة واقعية ملموسة',
    defaultStage: 'understand',
    defaultFocus: 'understand',
    legacyKind: 'narrative',
  },
  comparison: {
    type: 'comparison',
    labelAr: 'مقارنة وتمييز',
    shortHintAr: 'جدول مقابلة بين مفهومين مع القاعدة الذهبية',
    defaultStage: 'organize',
    defaultFocus: 'deduce',
    legacyKind: 'narrative',
  },
  classification: {
    type: 'classification',
    labelAr: 'تصنيف وشجرة عناصر',
    shortHintAr: 'أركان، شروط، أقسام، أو مراتب مرتبة بوضوح',
    defaultStage: 'organize',
    defaultFocus: 'memorize',
    legacyKind: 'narrative',
  },
  ruling_benefit: {
    type: 'ruling_benefit',
    labelAr: 'حكم / فائدة / قاعدة منهجية',
    shortHintAr: 'فائدة مستنبطة أو قاعدة تمييز أو تنبيه تصحيح',
    defaultStage: 'understand',
    defaultFocus: 'deduce',
    legacyKind: 'narrative',
  },
  summary: {
    type: 'summary',
    labelAr: 'خلاصة مركزة',
    shortHintAr: 'نقاط للحفظ السريع مرتبطة بمفاهيم المحور',
    defaultStage: 'retain',
    defaultFocus: 'memorize',
    legacyKind: 'memorization',
  },
  keywords_cue: {
    type: 'keywords_cue',
    labelAr: 'كلمات مفتاحية في السندات',
    shortHintAr: 'إشارات لفظية تساعد على استخراج الجواب في السند',
    defaultStage: 'bac_method',
    defaultFocus: 'deduce',
    legacyKind: 'methodology',
  },
  recall_check: {
    type: 'recall_check',
    labelAr: 'استرجاع نشط قصير',
    shortHintAr: 'سؤال خاطف يختبر تثبيت الفكرة قبل الانتقال',
    defaultStage: 'retain',
    defaultFocus: 'memorize',
    legacyKind: 'memorization',
  },
  applied_exercise: {
    type: 'applied_exercise',
    labelAr: 'تمرين تطبيقي',
    shortHintAr: 'وضعية أو سؤال تطبيق مرتبط بمخزون التدريب',
    defaultStage: 'apply',
    defaultFocus: 'deduce',
    legacyKind: 'narrative',
  },
  bac_methodology: {
    type: 'bac_methodology',
    labelAr: 'سؤال بكالوريا وإجابة منهجية',
    shortHintAr: 'تحليل فعل الأمر وتعليل الإجابة النموذجية الكاملة',
    defaultStage: 'bac_method',
    defaultFocus: 'deduce',
    legacyKind: 'methodology',
  },
}

const stringListSchema = z.array(z.string()).default([])

export const elementMetadataSchema = z.object({
  question: z.string().optional(),
  roadmapPoints: stringListSchema.optional(),
  linguisticMeaning: z.string().optional(),
  technicalDefinition: z.string().optional(),
  simplifiedExplanation: z.string().optional(),
  example: z.string().optional(),
  keywords: stringListSchema.optional(),
  textId: z.string().optional(),
  inferenceAspect: z.string().optional(),
  extractedRulings: stringListSchema.optional(),
  extractedBenefits: stringListSchema.optional(),
  scenarioContext: z.string().optional(),
  principleApplied: z.string().optional(),
  tableId: z.string().optional(),
  headers: stringListSchema.optional(),
  rows: z.array(z.array(z.string())).optional(),
  goldenRule: z.string().optional(),
  intro: z.string().optional(),
  items: z.array(z.object({ label: z.string(), detail: z.string().default('') })).optional(),
  subtype: z.enum(['ruling', 'benefit', 'method_rule', 'exam_trap']).optional(),
  sourceTextId: z.string().optional(),
  points: stringListSchema.optional(),
  targetElementIds: stringListSchema.optional(),
  cueWords: stringListSchema.optional(),
  answerHint: z.string().optional(),
  prompt: z.string().optional(),
  expectedAnswer: z.string().optional(),
  flashcardId: z.string().optional(),
  practiceId: z.string().optional(),
  examQuestionId: z.string().optional(),
  commandVerb: z.string().optional(),
  methodologyTip: z.string().optional(),
  expectedElements: stringListSchema.optional(),
  commonMistake: z.string().optional(),
})

export type ElementMetadata = z.infer<typeof elementMetadataSchema>

export function parseElementMetadata(
  _elementType: LessonElementType,
  raw: unknown,
): ElementMetadata {
  const input = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {}
  const parsed = elementMetadataSchema.safeParse(input)
  return parsed.success ? parsed.data : {}
}
