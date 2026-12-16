/**
 * قراءة لوحة التغطية (admin_coverage_board) وتحويلها إلى حكم مراحل قابل للعرض.
 * الحساب نفسه logic/coverage.ts — هنا تحويل وفقط، حتى لا تتكرر العتبات.
 */
import {
  computeUnitCoverage,
  type LearningStage,
  type SectionMaterial,
  STAGE_ORDER,
  type UnitCoverage,
} from '#/features/learning/logic/coverage'
import {
  ALL_SELECTION_MODES,
  type PracticeSelectionMode,
} from '#/features/learning/logic/interactive-practice'

export type BoardPractice = {
  status: 'draft' | 'published' | 'archived'
  selectionMode: PracticeSelectionMode
  correctChoiceIds: string[]
  modelAnswer: string | null
  hasInteractiveKey?: boolean
}

export type BoardSection = {
  id: string
  title: string
  learningObjective: string | null
  nodeCount: number
  lessonBlockCount: number
  summaryCount: number
  flashcardCount: number
  typedFlashcardCount: number
  mindmapNodeCount: number
  religiousTextCount: number
  practice: BoardPractice[]
  examSub: { status: 'draft' | 'published' | 'archived'; modelAnswer: string | null }[]
  commandVerbs: string[]
}

export type BoardUnit = {
  id: string
  title: string
  status: string
  isFree: boolean
  sections: BoardSection[]
}

export type BoardFramework = {
  id: string
  commandVerb: string | null
  approved: boolean
  steps: string[]
}

export type CoverageBoard = {
  units: BoardUnit[]
  summaryCounts: Record<string, number>
  methodologyFrameworks: BoardFramework[]
}

const STATUSES = ['draft', 'published', 'archived'] as const
const SELECTION_MODES = ALL_SELECTION_MODES

function rec(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number(value) || 0
}
function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
function nullableStr(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}
function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function parseSection(value: unknown): BoardSection {
  const row = rec(value)
  return {
    id: str(row.id),
    title: str(row.title),
    learningObjective: nullableStr(row.learningObjective),
    nodeCount: num(row.nodeCount),
    lessonBlockCount: num(row.lessonBlockCount),
    summaryCount: num(row.summaryCount),
    flashcardCount: num(row.flashcardCount),
    typedFlashcardCount: num(row.typedFlashcardCount),
    mindmapNodeCount: num(row.mindmapNodeCount),
    religiousTextCount: num(row.religiousTextCount),
    practice: list(row.practice).map((entry) => {
      const item = rec(entry)
      return {
        status: pick(item.status, STATUSES, 'draft'),
        selectionMode: pick(item.selectionMode, SELECTION_MODES, 'single'),
        correctChoiceIds: list(item.correctChoiceIds).filter(
          (id): id is string => typeof id === 'string',
        ),
        modelAnswer: nullableStr(item.modelAnswer),
        hasInteractiveKey: item.hasInteractiveKey === true,
      }
    }),
    examSub: list(row.examSub).map((entry) => {
      const item = rec(entry)
      return {
        status: pick(item.status, STATUSES, 'draft'),
        modelAnswer: nullableStr(item.modelAnswer),
      }
    }),
    commandVerbs: list(row.commandVerbs).filter(
      (verb): verb is string => typeof verb === 'string' && verb.trim() !== '',
    ),
  }
}

export function parseCoverageBoard(raw: unknown): CoverageBoard {
  const root = rec(raw)
  return {
    units: list(root.units).map((entry) => {
      const row = rec(entry)
      return {
        id: str(row.id),
        title: str(row.title),
        status: str(row.status),
        isFree: row.isFree === true,
        sections: list(row.sections).map(parseSection),
      }
    }),
    summaryCounts: Object.fromEntries(
      Object.entries(rec(root.summaryCounts)).map(([key, value]) => [key, num(value)]),
    ),
    methodologyFrameworks: list(root.methodologyFrameworks).map((entry) => {
      const row = rec(entry)
      return {
        id: str(row.id),
        commandVerb: nullableStr(row.command_verb ?? row.commandVerb),
        approved: row.approved === true,
        steps: list(row.steps).map((step) =>
          typeof step === 'string' ? step : str(rec(step).title),
        ),
      }
    }),
  }
}

/** عدد قوالب المنهجية المعتمدة التي تغطي أوامر التقسيم. */
export function methodologyCountFor(
  section: BoardSection,
  frameworks: readonly BoardFramework[],
): number {
  const verbs = new Set(section.commandVerbs)
  return frameworks.filter(
    (framework) =>
      framework.approved && framework.commandVerb !== null && verbs.has(framework.commandVerb),
  ).length
}

export function sectionMaterial(
  section: BoardSection,
  frameworks: readonly BoardFramework[],
): SectionMaterial {
  return {
    sectionId: section.id,
    sectionTitle: section.title,
    lessonBlockCount: section.lessonBlockCount,
    mindmapNodeCount: section.mindmapNodeCount,
    summaryCount: section.summaryCount,
    flashcardCount: section.flashcardCount,
    typedFlashcardCount: section.typedFlashcardCount,
    religiousTextCount: section.religiousTextCount,
    practice: section.practice,
    examSub: section.examSub,
    methodologyTemplateCount: methodologyCountFor(section, frameworks),
  }
}

export type UnitBoardRow = {
  unit: BoardUnit
  coverage: UnitCoverage
  /** المراحل التي لا يمكن تقديمها لأي طالب في هذه الوحدة. */
  blockedStages: LearningStage[]
  /** تقسيمات بلا هدف مكتوب: يمنع ربط الأسئلة بالطبقة المرجعية. */
  sectionsWithoutObjective: number
  sectionsWithoutNodes: number
}

export function buildUnitRows(board: CoverageBoard): UnitBoardRow[] {
  return board.units.map((unit) => {
    const coverage = computeUnitCoverage(
      unit.sections.map((section) => sectionMaterial(section, board.methodologyFrameworks)),
    )
    return {
      unit,
      coverage,
      blockedStages: STAGE_ORDER.filter((stage) => coverage.stages[stage].level === 'missing'),
      sectionsWithoutObjective: unit.sections.filter((section) => !section.learningObjective)
        .length,
      sectionsWithoutNodes: unit.sections.filter((section) => section.nodeCount === 0).length,
    }
  })
}

export const SUMMARY_LABELS: Record<string, string> = {
  practiceWithoutKey: 'تمارين منشورة بلا مفتاح إجابة',
  practiceUnlinked: 'تمارين غير مربوطة بعقدة معرفية في المحاور',
  examSubsWithoutModel: 'فروع امتحان بلا إجابة نموذجية',
  examSubsUnlinked: 'فروع امتحان غير مربوطة بالمرجع العلمي',
  untypedFlashcards: 'بطاقات FSRS بلا نوع قابل للجدولة',
  cardsUnlinked: 'بطاقات غير مربوطة بعقدة معرفية',
  nodesWithoutSection: 'عُقد معرفية بلا محور',
  untaggedCommandVerbs: 'أوامر أسئلة بلا تصنيف',
}
