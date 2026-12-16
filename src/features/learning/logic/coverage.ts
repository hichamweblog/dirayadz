/**
 * تغطية المراحل: هل المحتوى المنشور فعلاً يسمح بتقديم كل مرحلة من مراحل
 * التعلّم الخمس لكل تقسيم؟ تُستعمل في لوحة الإدارة (CoverageBoard) وفي قرار
 * الخادم أي مرحلة يمكن فتحها في الجلسة.
 *
 * لا تُحسب التغطية من عدد الصفوف فقط، بل من قابلية العنصر للاستعمال:
 * سؤال بلا مفتاح/نموذج لا يغطي مرحلة «أجيب بمنهجية».
 */
import {
  evaluateExamAnswerability,
  evaluatePracticeAnswerability,
  type GuidanceLevel,
  type PracticeSelectionMode,
} from './answering'

export type LearningStage = 'understand' | 'memorize' | 'recall' | 'answer' | 'master'

export const STAGE_ORDER: readonly LearningStage[] = [
  'understand',
  'memorize',
  'recall',
  'answer',
  'master',
]

export const STAGE_LABELS: Record<LearningStage, string> = {
  understand: 'أفهم',
  memorize: 'أحفظ',
  recall: 'أسترجع',
  answer: 'أجيب بمنهجية',
  master: 'أتقن',
}

export type StageLevel = 'full' | 'partial' | 'missing'

export const LEVEL_LABELS: Record<StageLevel, string> = {
  full: 'مكتملة',
  partial: 'ناقصة',
  missing: 'غير متاحة',
}

/** مواد تقسيم واحد كما يقرأها الخادم من جداول المحتوى. */
export type SectionMaterial = {
  readonly sectionId: string
  readonly sectionTitle: string
  /** كتل الدرس المنشورة غير المحذوفة. */
  readonly lessonBlockCount: number
  /** فروع خريطة ذهنية منشورة مرتبطة بالتقسيم. */
  readonly mindmapNodeCount: number
  /** ملخصات الحفظ المنشورة. */
  readonly summaryCount: number
  /** بطاقات الحفظ المنشورة. */
  readonly flashcardCount: number
  /** بطاقات لها card_type صالح للجدولة (نوع/خانة/عقدة). */
  readonly typedFlashcardCount: number
  /** نصوص شرعية مرتبطة بالتقسيم. */
  readonly religiousTextCount: number
  /** عناصر تدريب كاملة الإمكانات (سؤال + خيارات/نموذج). */
  readonly practice: readonly PracticeMaterial[]
  /** فرعيات أسئلة الامتحان مع نماذجها. */
  readonly examSub: readonly ExamSubMaterial[]
  /** قوالب المنهجية المعتمدة التي تغطي أوامر هذا التقسيم. */
  readonly methodologyTemplateCount: number
}

export type PracticeMaterial = {
  readonly status: 'draft' | 'published' | 'archived'
  readonly selectionMode: PracticeSelectionMode
  readonly correctChoiceIds: readonly string[]
  readonly modelAnswer: string | null
  readonly hasInteractiveKey?: boolean
}

export type ExamSubMaterial = {
  readonly status: 'draft' | 'published' | 'archived'
  readonly modelAnswer: string | null
}

export type StageCoverage = {
  readonly stage: LearningStage
  readonly level: StageLevel
  readonly coveredSections: number
  readonly totalSections: number
  readonly blockers: readonly string[]
}

export type UnitCoverage = {
  readonly totalSections: number
  readonly stages: Record<LearningStage, StageCoverage>
  /** المراحل التي يمكن تقديمها الآن (ليست missing). */
  readonly servableStages: readonly LearningStage[]
}

/** أقل عدد عناصر للاعتماد على المرحلة في تقسيم واحد. */
const STAGE_THRESHOLDS = {
  understandBlocks: 2,
  memorizeCards: 3,
  answerItems: 3,
  masterSubs: 3,
} as const

function levelFrom(count: number, fullAt: number): StageLevel {
  if (count <= 0) return 'missing'
  if (count < fullAt) return 'partial'
  return 'full'
}

function answerablePracticeCount(items: readonly PracticeMaterial[]): number {
  return items.filter((item) => {
    if (item.status !== 'published') return false
    return evaluatePracticeAnswerability({
      selectionMode: item.selectionMode,
      correctChoiceIds: item.correctChoiceIds,
      modelAnswer: item.modelAnswer,
      hasInteractiveKey: item.hasInteractiveKey,
    }).ok
  }).length
}

function answerableExamSubCount(items: readonly ExamSubMaterial[]): number {
  return items.filter((item) => {
    if (item.status !== 'published') return false
    return evaluateExamAnswerability({ modelAnswer: item.modelAnswer }).ok
  }).length
}

/** مستوى مرحلة داخل تقسيم واحد. */
export function computeSectionStageLevels(
  material: SectionMaterial,
): Record<LearningStage, StageLevel> {
  const practiceReady = answerablePracticeCount(material.practice)
  const examReady = answerableExamSubCount(material.examSub)
  const cardsForSummaries =
    material.summaryCount > 0 ? Math.min(material.flashcardCount, material.summaryCount) : 0
  const schedulableCards =
    material.typedFlashcardCount >= STAGE_THRESHOLDS.memorizeCards
      ? material.typedFlashcardCount
      : 0

  return {
    understand:
      material.lessonBlockCount >= STAGE_THRESHOLDS.understandBlocks &&
      (material.mindmapNodeCount > 0 || material.religiousTextCount > 0)
        ? 'full'
        : material.lessonBlockCount > 0
          ? 'partial'
          : 'missing',
    memorize: levelFrom(cardsForSummaries, STAGE_THRESHOLDS.memorizeCards),
    recall: levelFrom(schedulableCards, STAGE_THRESHOLDS.memorizeCards),
    answer: levelFrom(practiceReady, STAGE_THRESHOLDS.answerItems),
    master:
      examReady === 0 || material.methodologyTemplateCount === 0
        ? examReady > 0
          ? 'partial'
          : 'missing'
        : levelFrom(examReady, STAGE_THRESHOLDS.masterSubs),
  }
}

function rollup(levels: readonly StageLevel[]): StageLevel {
  if (levels.length === 0) return 'missing'
  if (levels.every((level) => level === 'full')) return 'full'
  if (levels.every((level) => level === 'missing')) return 'missing'
  return 'partial'
}

function stageBlockers(
  stage: LearningStage,
  materials: readonly SectionMaterial[],
  levels: readonly StageLevel[],
): string[] {
  const missing = materials.filter((_material, index) => levels[index] === 'missing')
  const partial = materials.filter((_material, index) => levels[index] === 'partial')
  const blockers: string[] = []
  const label = STAGE_LABELS[stage]

  if (stage === 'understand') {
    if (missing.length > 0) blockers.push(`${missing.length} تقسيم بلا درس منشور — ${label} مغلقة`)
    if (partial.length > 0)
      blockers.push(`${partial.length} تقسيم بكتلة درس واحدة فقط — شرح غير كافٍ`)
  }
  if (stage === 'memorize') {
    const noSummary = materials.filter((m) => m.summaryCount === 0)
    if (noSummary.length > 0)
      blockers.push(`${noSummary.length} تقسيم بلا ملخص حفظ — ${label} لا تُبنى`)
    const thinCards = materials.filter((m) => m.summaryCount > 0 && m.flashcardCount === 0)
    if (thinCards.length > 0)
      blockers.push(`${thinCards.length} تقسيم بملخص بلا بطاقات — الحفظ غير قابل للتنفيذ`)
  }
  if (stage === 'recall') {
    const noCards = materials.filter((m) => m.flashcardCount === 0)
    if (noCards.length > 0)
      blockers.push(`${noCards.length} تقسيم بلا بطاقات حفظ — ${label} لا يعمل`)
    const untyped = materials.filter((m) => m.flashcardCount > 0 && m.typedFlashcardCount === 0)
    if (untyped.length > 0)
      blockers.push(`${untyped.length} تقسيم ببطاقات بلا card_type — جدولة FSRS لا تعمل (${label})`)
  }
  if (stage === 'answer') {
    const noItems = materials.filter((m) => m.practice.length === 0)
    if (noItems.length > 0) blockers.push(`${noItems.length} تقسيم بلا عناصر تدريب`)
    const unkeyed = materials.filter(
      (m) => m.practice.length > 0 && answerablePracticeCount(m.practice) === 0,
    )
    if (unkeyed.length > 0)
      blockers.push(
        `${unkeyed.length} تقسيم بتدريب بلا مفتاح/نموذج — لا تغذية راجعة، ${label} مغلقة`,
      )
  }
  if (stage === 'master') {
    const noExam = materials.filter((m) => m.examSub.length === 0)
    if (noExam.length > 0) blockers.push(`${noExam.length} تقسيم بلا فروع أسئلة امتحان`)
    const noModel = materials.filter(
      (m) => m.examSub.length > 0 && answerableExamSubCount(m.examSub) === 0,
    )
    if (noModel.length > 0) blockers.push(`${noModel.length} تقسيم بأسئلة بلا إجابات نموذجية`)
    const noMethod = materials.filter((m) => m.methodologyTemplateCount === 0)
    if (noMethod.length > 0)
      blockers.push(`${noMethod.length} تقسيم بلا قالب منهجية معتمد — الإتقان غير قابل للحكم`)
  }
  return blockers
}

/** تغطية وحدة كاملة: مستوى كل مرحلة على مستوى كل التقسيمات. */
export function computeUnitCoverage(materials: readonly SectionMaterial[]): UnitCoverage {
  const perSection = materials.map((material) => computeSectionStageLevels(material))

  const stages = {} as Record<LearningStage, StageCoverage>
  for (const stage of STAGE_ORDER) {
    const levels = perSection.map((section) => section[stage])
    const covered = levels.filter((level) => level !== 'missing').length
    stages[stage] = {
      stage,
      level: rollup(levels),
      coveredSections: covered,
      totalSections: materials.length,
      blockers: stageBlockers(stage, materials, levels),
    }
  }

  return {
    totalSections: materials.length,
    stages,
    servableStages: STAGE_ORDER.filter((stage) => stages[stage].level !== 'missing'),
  }
}

/** هل يمكن تقديم هذه المرحلة الآن في هذه الوحدة؟ */
export function canServeStage(coverage: UnitCoverage, stage: LearningStage): boolean {
  return coverage.stages[stage].level !== 'missing'
}

export type StageGuidance = {
  readonly stage: LearningStage
  readonly level: GuidanceLevel
}

/**
 * ربط مستوى التغطية بالمرافقة الافتراضية للمرحلة: مراحل غير مكتملة التغطية
 * تبدأ بمرافقة كاملة دائماً.
 */
export function defaultGuidanceForStage(coverage: UnitCoverage): readonly StageGuidance[] {
  return STAGE_ORDER.map((stage) => {
    const level = coverage.stages[stage].level
    return {
      stage,
      level: level === 'full' ? 'semi_guided' : 'guided',
    }
  })
}

/** أضعف مرحلة في الوحدة: يحدّد ما يجب على الإدارة إصلاحه أولاً. */
export function weakestStage(coverage: UnitCoverage): LearningStage | null {
  for (const stage of STAGE_ORDER) {
    if (coverage.stages[stage].level !== 'full') return stage
  }
  return null
}
