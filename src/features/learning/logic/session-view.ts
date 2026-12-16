/**
 * نماذج قراءة حمولة الجلسة (jsonb القادمة من private.session_payload).
 * منطق خالص: لا استدعاءات شبكة، قابل للاختبار، ويُستعمل في الخادم والواجهة.
 */

import type { GuidanceLevel } from './answering'
import type { SourceTextView } from './book-parser'
import type { LearningStage } from './coverage'

export type SessionMode = 'understanding' | 'practice' | 'exam'
export type SessionStatus = 'active' | 'completed' | 'abandoned' | 'expired'
export type SessionItemType = 'practice' | 'exam_sub'
export type SessionOutcome =
  | 'pending'
  | 'correct'
  | 'incorrect'
  | 'not_scored'
  | 'self_assessed'
  | 'skipped'

export type SessionView = {
  id: string
  unitId: string
  sectionId: string | null
  mode: SessionMode
  stage: LearningStage | null
  status: SessionStatus
  cursor: number
  total: number
  startedAt: string
  expiresAt: string
  completedAt: string | null
}

export type NodeReferenceView = {
  id: string
  title: string | null
  coreSummary: string | null
  classification: string | null
  approvalStatus: string | null
  officialElements: { label: string | null; detail: string | null; verification: string | null }[]
}

import {
  ALL_SELECTION_MODES,
  type PracticeAnswerSpec,
  type PracticeInteractionData,
  type PracticeSelectionMode,
  parseAnswerSpec,
  parseInteractionData,
} from './interactive-practice'

export type PracticeItemView = {
  kind: string
  skill: string | null
  prompt: string
  selectionMode: PracticeSelectionMode
  difficulty: number
  source: string | null
  textId: string | null
  choices: { id: string; body: string }[]
  sourceText: SourceTextView | null
  interactionData: PracticeInteractionData | null
}

export type ExamSubQuestionView = {
  id: string
  label: string | null
  commandVerb: string | null
  prompt: string
  position: number
}

export type ExamItemView = {
  questionId: string
  kind: string
  year: number | null
  topic: string | null
  passage: string | null
  label: string | null
  commandVerb: string | null
  prompt: string
  nodeIds: string[]
  subQuestions: ExamSubQuestionView[]
}

export type SessionFeedbackView = {
  attemptId: string
  selectedChoiceIds: string[]
  studentAnswer: string | null
  isCorrect: boolean | null
  selfAssessment: string | null
  confirmedOnPaper: boolean
  revealed: boolean
}

export type SessionItemView = {
  ordinal: number
  itemId: string
  itemType: SessionItemType
  sectionId: string | null
  stage: LearningStage
  guidance: GuidanceLevel
  answered: boolean
  outcome: SessionOutcome
  practice: PracticeItemView | null
  exam: ExamItemView | null
  methodologySteps: string[]
  references: NodeReferenceView[]
  feedback: SessionFeedbackView | null
}

export type SessionStatsView = {
  answered: number
  correct: number
  incorrect: number
  remaining: number
}

export type SessionPayload = {
  session: SessionView
  item: SessionItemView | null
  stats: SessionStatsView
  outcomes: Record<string, SessionOutcome>
  resumed: boolean
}

export type SubmitResultView = {
  attemptId: string
  isCorrect: boolean | null
  correctChoiceIds: string[]
  modelAnswer: string | null
  answerSpec: PracticeAnswerSpec | null
  selfCheckCriteria: string[]
  explanation: string | null
  alreadySubmitted: boolean
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function nullableStr(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function bool(value: unknown): boolean {
  return value === true
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** jsonb_steps قد يكون مصفوفة مصفوفات (تجميع) أو قائمة نصوص. */
function flattenSteps(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const entry of value) {
    if (typeof entry === 'string') out.push(entry)
    else if (Array.isArray(entry)) {
      for (const step of entry) if (typeof step === 'string') out.push(step)
    } else if (typeof entry === 'object' && entry !== null && 'title' in entry) {
      const title = (entry as Record<string, unknown>).title
      if (typeof title === 'string') out.push(title)
    }
  }
  return out
}

const MODES: SessionMode[] = ['understanding', 'practice', 'exam']
const STATUSES: SessionStatus[] = ['active', 'completed', 'abandoned', 'expired']
const STAGES: LearningStage[] = ['understand', 'memorize', 'recall', 'answer', 'master']
const OUTCOMES: SessionOutcome[] = [
  'pending',
  'correct',
  'incorrect',
  'not_scored',
  'self_assessed',
  'skipped',
]
const GUIDANCE: GuidanceLevel[] = ['guided', 'semi_guided', 'independent']

function pick<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

export function parseSessionPayload(raw: unknown): SessionPayload {
  const root = asRecord(raw)
  const session = asRecord(root.session)
  const stats = asRecord(root.stats)
  const outcomes = asRecord(root.outcomes)
  const item = root.item === null || root.item === undefined ? null : parseItem(root.item)

  const parsedOutcomes: Record<string, SessionOutcome> = {}
  for (const [key, value] of Object.entries(outcomes)) {
    parsedOutcomes[key] = pick(value, OUTCOMES, 'pending')
  }

  return {
    session: {
      id: str(session.id),
      unitId: str(session.unit_id),
      sectionId: nullableStr(session.section_id),
      mode: pick(session.mode, MODES, 'practice'),
      stage:
        session.stage === null || session.stage === undefined
          ? null
          : pick(session.stage, STAGES, 'answer'),
      status: pick(session.status, STATUSES, 'active'),
      cursor: num(session.cursor),
      total: num(session.total),
      startedAt: str(session.started_at),
      expiresAt: str(session.expires_at),
      completedAt: nullableStr(session.completed_at),
    },
    item,
    stats: {
      answered: num(stats.answered),
      correct: num(stats.correct),
      incorrect: num(stats.incorrect),
      remaining: num(stats.remaining),
    },
    outcomes: parsedOutcomes,
    resumed: bool(root.resumed),
  }
}

function parseItem(value: unknown): SessionItemView | null {
  const raw = asRecord(value)
  if (typeof raw.item_id !== 'string') return null
  const practice =
    raw.practice === null || raw.practice === undefined ? null : asRecord(raw.practice)
  const exam = raw.exam === null || raw.exam === undefined ? null : asRecord(raw.exam)
  const feedback =
    raw.feedback === null || raw.feedback === undefined ? null : asRecord(raw.feedback)
  const rawChoices: unknown[] = practice && Array.isArray(practice.choices) ? practice.choices : []
  const choices = rawChoices
    .map((entry) => {
      const row = asRecord(entry)
      return { id: str(row.id), body: str(row.body) }
    })
    .filter((choice) => choice.id.length > 0)

  // المراجع تأتي داخل كائن السؤال (practice/exam) في حمولة الخادم.
  const refs = raw.references ?? practice?.references ?? exam?.references

  return {
    ordinal: num(raw.ordinal),
    itemId: raw.item_id,
    itemType: pick(raw.item_type, ['practice', 'exam_sub'] as SessionItemType[], 'practice'),
    sectionId: nullableStr(raw.section_id),
    stage: pick(raw.stage, STAGES, 'answer'),
    guidance: pick(raw.guidance, GUIDANCE, 'guided'),
    answered: bool(raw.answered),
    outcome: pick(raw.outcome, OUTCOMES, 'pending'),
    practice: practice
      ? (() => {
          const selectionMode = pick(practice.selection_mode, [...ALL_SELECTION_MODES], 'single')
          return {
            kind: str(practice.kind, 'practice'),
            skill: nullableStr(practice.skill),
            prompt: str(practice.prompt),
            selectionMode,
            difficulty: num(practice.difficulty, 2),
            source: nullableStr(practice.source),
            textId: nullableStr(practice.text_id),
            sourceText: parseSourceText(practice.source_text),
            choices,
            interactionData: parseInteractionData(practice.interaction_data, selectionMode),
          }
        })()
      : null,
    exam: exam
      ? (() => {
          const fallbackSub: ExamSubQuestionView = {
            id: raw.item_id,
            label: nullableStr(exam.label),
            commandVerb: nullableStr(exam.command_verb),
            prompt: str(exam.prompt),
            position: 0,
          }
          const rawSubs = Array.isArray(exam.sub_questions) ? exam.sub_questions : []
          const parsedSubs = rawSubs
            .map((entry, idx): ExamSubQuestionView | null => {
              const row = asRecord(entry)
              if (typeof row.id !== 'string' || !row.id) return null
              return {
                id: row.id,
                label: nullableStr(row.label),
                commandVerb: nullableStr(row.command_verb),
                prompt: str(row.prompt),
                position: num(row.position, idx),
              }
            })
            .filter((sub): sub is ExamSubQuestionView => sub !== null)
          return {
            questionId: str(exam.question_id),
            kind: str(exam.kind),
            year: typeof exam.year === 'number' ? exam.year : null,
            topic: nullableStr(exam.topic),
            passage: nullableStr(exam.passage),
            label: nullableStr(exam.label),
            commandVerb: nullableStr(exam.command_verb),
            prompt: str(exam.prompt),
            nodeIds: strings(exam.node_ids),
            subQuestions: parsedSubs.length > 0 ? parsedSubs : [fallbackSub],
          }
        })()
      : null,
    methodologySteps: flattenSteps(raw.methodology_steps),
    references: parseReferences(refs),
    feedback: feedback
      ? {
          attemptId: str(feedback.attempt_id),
          selectedChoiceIds: strings(feedback.selected_choice_ids),
          studentAnswer: nullableStr(feedback.student_answer),
          isCorrect: typeof feedback.is_correct === 'boolean' ? feedback.is_correct : null,
          selfAssessment: nullableStr(feedback.self_assessment),
          confirmedOnPaper: bool(feedback.confirmed_on_paper),
          revealed: bool(feedback.revealed),
        }
      : null,
  }
}

/** إزالة تكرار العناصر الرسمية: العرض يحتاج مفاتيح فريدة بلا فهرس. */

function parseSourceText(value: unknown): PracticeItemView['sourceText'] {
  if (value === null || value === undefined) return null
  const row = asRecord(value)
  if (typeof row.body !== 'string') return null
  return {
    kind: pick(row.kind, ['quran', 'hadith', 'athar', 'figh_text', 'historical_document'], 'quran'),
    body: row.body,
    reference: nullableStr(row.reference),
    surah: nullableStr(row.surah),
    ayah: nullableStr(row.ayah),
  }
}

// official_elements.verification عمود jsonb فيه أثر مطابقة الكتاب: {page, method}.
const VERIFICATION_METHOD_LABELS: Record<string, string> = {
  exact: 'مطابقة حرفية للمقرر',
  fuzzy: 'تطابق تقريبي',
  weak_fuzzy: 'تطابق ضعيف — يحتاج تحقّقًا يدويًا',
  manual: 'تحقّق يدوي',
}
const NODE_APPROVAL_LABELS: Record<string, string> = {
  within_approved_scope: 'معتمد',
  needs_verification: 'بانتظار التحقق',
  out_of_scope: 'خارج المقرر',
}

/** وصف حقل التحقّق: صفحة المقرر + عبارة الطريقة، مع قبول النص الحر. */
export function describeVerification(value: unknown): {
  detail: string | null
  verification: string | null
} {
  if (typeof value === 'string') return { detail: null, verification: value.trim() || null }
  const row = asRecord(value)
  const page = typeof row.page === 'number' ? row.page : Number(row.page)
  const method = nullableStr(row.method)
  const note = nullableStr(row.note)
  return {
    detail: Number.isFinite(page) && page > 0 ? `المقرر، ص ${String(page)}` : null,
    verification: note ?? (method ? (VERIFICATION_METHOD_LABELS[method] ?? method) : null),
  }
}

/**
 * العُقد المرجعية كما تبنيها private.knowledge_node_reference: عنوان العُقدة
 * وملخّصها وتصنيفها وحالة اعتمادها، مع عناصرها الرسمية.
 */
function parseReferences(value: unknown): NodeReferenceView[] {
  if (!Array.isArray(value)) return []
  return value.map((entry) => {
    const node = asRecord(entry)
    const elements = Array.isArray(node.officialElements)
      ? node.officialElements
      : Array.isArray(node.official_elements)
        ? node.official_elements
        : []
    const approvalStatus =
      nullableStr(node.approvalStatus) ?? nullableStr(node.approval_status) ?? null
    return {
      id: str(node.id),
      title: nullableStr(node.title),
      coreSummary: nullableStr(node.coreSummary) ?? nullableStr(node.core_summary) ?? null,
      classification: nullableStr(node.classification),
      approvalStatus,
      officialElements: elements.map((element) => {
        const row = asRecord(element)
        const described = describeVerification(row.verification)
        return {
          label: nullableStr(row.title),
          detail: described.detail,
          verification:
            described.verification ??
            (approvalStatus ? (NODE_APPROVAL_LABELS[approvalStatus] ?? null) : null),
        }
      }),
    }
  })
}

export type SubmitSessionResult = SubmitResultView & { payload?: SessionPayload }

/** إزالة تكرار العناصر الرسمية: العرض يحتاج مفاتيح فريدة بلا فهرس. */
export function uniqueElements(
  elements: NodeReferenceView['officialElements'],
): NodeReferenceView['officialElements'] {
  const seen = new Set<string>()
  const out: NodeReferenceView['officialElements'] = []
  for (const element of elements) {
    const key = `${element.label ?? ''}|${element.detail ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(element)
  }
  return out
}

export function parseSubmitResult(raw: unknown): SubmitSessionResult {
  const root = asRecord(raw)
  const payload = root.payload === undefined ? null : parseSessionPayload(root.payload)
  return {
    attemptId: str(root.attempt_id),
    isCorrect: typeof root.is_correct === 'boolean' ? root.is_correct : null,
    correctChoiceIds: strings(root.correct_choice_ids),
    modelAnswer: nullableStr(root.model_answer),
    answerSpec: parseAnswerSpec(root.answer_spec),
    selfCheckCriteria: strings(root.self_check_criteria),
    explanation: nullableStr(root.explanation),
    alreadySubmitted: bool(root.already_submitted),
    payload: payload ?? undefined,
  }
}
