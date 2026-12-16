import { useMemo, useState } from 'react'
import type { CmsRow } from '#/features/admin/components/cms/form-state'
import type {
  AdminExamPreviewItem,
  AdminPracticePreviewItem,
} from '#/features/admin/components/editor/AdminPillarPreviewCards'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  entityToWorkspaceTab,
  sortCmsRows,
  toContentTables,
  toDistinctionTables,
  toEnrichmentItems,
  toLessonBlocks,
  toLessonSections,
  toReligiousTexts,
} from '#/features/admin/logic/wysiwyg'
import type { LessonData } from '#/features/learning/components/LessonReader'
import {
  ALL_SELECTION_MODES,
  type PracticeSelectionMode,
  parseAnswerSpec,
  parseInteractionData,
} from '#/features/learning/logic/interactive-practice'
import { resolveMindmapNodeSummary } from '#/features/learning/logic/mindmap'
import type {
  MemorizationView,
  MindmapNodeView,
  UnitFlashcardView,
} from '#/features/learning/server/review.fns'

export type StudioMode = 'understand' | 'memorize' | 'practice' | 'exam' | 'reference' | 'preview'
export type PreviewPillar = 'understand' | 'memorize' | 'practice' | 'exam'

export type StudioUnitHeader = {
  id: string
  title_ar: string
  subtitle_ar: string | null
  learning_objective?: string | null
  official_unit_numbers?: number[] | null
  unit_archetype?: string | null
  video_url?: string | null
  is_free: boolean
  status: string
  position: number
  updated_at?: string | null
}

export type StudioPayload = {
  schemaExtended?: boolean
  nodes: { id: string; title: string }[]
  sections: CmsRow[]
  lessonStages?: CmsRow[]
  blocks: CmsRow[]
  contentRelations?: CmsRow[]
  memorization: CmsRow[]
  flashcards: CmsRow[]
  practice: CmsRow[]
  examQuestions: CmsRow[]
  texts: CmsRow[]
  tables: CmsRow[]
  distinctionTables: CmsRow[]
  rules: CmsRow[]
  benefits: CmsRow[]
  choices: CmsRow[]
  answerKeys: CmsRow[]
  examSubQuestions: CmsRow[]
  modelAnswers: CmsRow[]
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  revisions: CmsRow[]
}

function initialStudioMode(initialEntity?: CmsEntity | null): StudioMode {
  if (!initialEntity) return 'understand'
  const mapped = entityToWorkspaceTab(initialEntity)
  if (mapped === 'review') return 'memorize'
  if (mapped === 'practice') return 'practice'
  if (mapped === 'exam') return 'exam'
  return 'understand'
}

const PREVIEW_VISIBLE_STATUSES = new Set(['published', 'draft', 'in_review'])

function isPreviewVisibleRow(row: CmsRow): boolean {
  return typeof row.status !== 'string' || PREVIEW_VISIBLE_STATUSES.has(row.status)
}

export function buildPreviewLesson(
  unit: StudioUnitHeader,
  sections: CmsRow[],
  payload: Pick<
    StudioPayload,
    'blocks' | 'memorization' | 'tables' | 'distinctionTables' | 'texts' | 'rules' | 'benefits'
  >,
): LessonData {
  const hiddenSectionIds = new Set(
    sections.filter((row) => !isPreviewVisibleRow(row)).map((row) => String(row.id)),
  )
  const visibleSections = sections.filter((row) => !hiddenSectionIds.has(String(row.id)))
  const belongsToVisibleSection = (row: CmsRow) =>
    typeof row.section_id !== 'string' || !hiddenSectionIds.has(row.section_id)

  return {
    unitId: unit.id,
    unitTitle: unit.title_ar,
    scope: `preview:${unit.id}`,
    officialUnitNumbers: unit.official_unit_numbers ?? [],
    objective: unit.learning_objective ?? null,
    videoUrl: unit.video_url ?? null,
    sections: toLessonSections(visibleSections),
    blocks: toLessonBlocks(
      payload.blocks.filter((row) => isPreviewVisibleRow(row) && belongsToVisibleSection(row)),
    ),
    memorization: sortCmsRows(
      payload.memorization.filter(
        (row) => isPreviewVisibleRow(row) && row.show_in_lesson !== false,
      ),
    ).map((row) => ({
      id: String(row.id),
      body: String(row.body ?? ''),
      emphasis: [],
    })),
    tables: toContentTables(
      payload.tables.filter((row) => isPreviewVisibleRow(row) && belongsToVisibleSection(row)),
    ),
    distinctionTables: toDistinctionTables(
      payload.distinctionTables.filter(
        (row) => isPreviewVisibleRow(row) && belongsToVisibleSection(row),
      ),
    ),
    texts: toReligiousTexts(payload.texts.filter(isPreviewVisibleRow)),
    rules: toEnrichmentItems(payload.rules.filter(isPreviewVisibleRow)),
    benefits: toEnrichmentItems(payload.benefits.filter(isPreviewVisibleRow)),
    readingCompletedAt: null,
    completedSectionIds: [],
    lastItemId: null,
  }
}

export function buildPreviewReview(
  unit: Pick<StudioUnitHeader, 'title_ar'>,
  payload: Pick<StudioPayload, 'memorization' | 'mindmap' | 'mindmapNodes' | 'flashcards'>,
) {
  const mappedMem: Array<MemorizationView & { nodeIds: string[] }> = sortCmsRows(
    payload.memorization.filter(
      (row) => isPreviewVisibleRow(row) && row.show_in_memorize !== false,
    ),
  ).map((row) => ({
    id: String(row.id),
    title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : null,
    body: String(row.body ?? ''),
    isOfficialConceptual: row.is_official_conceptual !== false,
    hiddenPhrases: Array.isArray(row.hidden_phrases)
      ? row.hidden_phrases.map((p) => String(p ?? '')).filter(Boolean)
      : [],
    nodeIds: Array.isArray(row.node_ids) ? row.node_ids.map((x) => String(x)) : [],
  }))

  const officialMem: MemorizationView[] = mappedMem
    .filter((row) => row.isOfficialConceptual)
    .map(({ id, title, body, isOfficialConceptual, hiddenPhrases }) => ({
      id,
      title,
      body,
      isOfficialConceptual,
      hiddenPhrases,
    }))

  const memById = new Map(mappedMem.map((m) => [m.id, { title: m.title, body: m.body }]))
  const memByNodeId = new Map<string, string[]>()
  for (const m of mappedMem) {
    const txt = m.title ? `${m.title}\n${m.body}` : m.body
    for (const nId of m.nodeIds) {
      const list = memByNodeId.get(nId)
      if (list) list.push(txt)
      else memByNodeId.set(nId, [txt])
    }
  }

  const mindmapNodes: MindmapNodeView[] = sortCmsRows(
    payload.mindmapNodes.filter(isPreviewVisibleRow),
  ).map((node) => {
    const nodeIds = Array.isArray(node.node_ids) ? node.node_ids.map((x) => String(x)) : []
    const rawSummary =
      typeof node.summary_content === 'string' && node.summary_content.trim()
        ? node.summary_content.trim()
        : null
    const memorizationId =
      typeof node.memorization_id === 'string' && node.memorization_id.trim()
        ? node.memorization_id.trim()
        : null
    return {
      id: String(node.id),
      parentId: typeof node.parent_id === 'string' ? node.parent_id : null,
      title: String(node.title ?? ''),
      memorizationId,
      nodeIds,
      summaryContent: resolveMindmapNodeSummary(
        { summaryContent: rawSummary, memorizationId, nodeIds },
        { memorizationById: memById, memorizationByNodeId: memByNodeId },
      ),
    }
  })

  const unitFlashcards: UnitFlashcardView[] = sortCmsRows(
    payload.flashcards.filter(isPreviewVisibleRow),
  ).map((card) => ({
    id: String(card.id),
    front: String(card.front ?? ''),
    back: String(card.back ?? ''),
  }))

  return {
    mindmap: payload.mindmap
      ? {
          title: String(payload.mindmap.title ?? `خريطة ${unit.title_ar}`),
          rootTitle: String(payload.mindmap.root_title ?? unit.title_ar),
          nodes: mindmapNodes,
        }
      : null,
    memorization: officialMem,
    unitFlashcards,
  }
}

export function useAuthoringStudio({
  unit,
  sections,
  payload,
  initialEntity,
}: {
  unit: StudioUnitHeader
  sections: CmsRow[]
  payload: StudioPayload
  initialEntity?: CmsEntity | null
}) {
  const [mode, setMode] = useState<StudioMode>(() => initialStudioMode(initialEntity))
  const [previewViewport, setPreviewViewport] = useState<'mobile' | 'desktop'>('desktop')
  const [previewPillar, setPreviewPillar] = useState<PreviewPillar>('understand')

  const previewLesson = useMemo(
    () => buildPreviewLesson(unit, sections, payload),
    [payload, sections, unit],
  )

  const previewReview = useMemo(
    () =>
      buildPreviewReview(
        { title_ar: unit.title_ar },
        {
          memorization: payload.memorization,
          mindmap: payload.mindmap,
          mindmapNodes: payload.mindmapNodes,
          flashcards: payload.flashcards,
        },
      ),
    [
      payload.flashcards,
      payload.memorization,
      payload.mindmap,
      payload.mindmapNodes,
      unit.title_ar,
    ],
  )

  const previewPractice: AdminPracticePreviewItem[] = useMemo(() => {
    const textById = new Map(toReligiousTexts(payload.texts).map((t) => [t.id, t]))
    const keyById = new Map(payload.answerKeys.map((k) => [String(k.practice_id), k]))
    const validModes = new Set<string>(ALL_SELECTION_MODES)

    return sortCmsRows(
      payload.practice.filter((row) => typeof row.status !== 'string' || row.status !== 'archived'),
    ).map((row) => {
      const id = String(row.id)
      const rawMode = String(row.selection_mode ?? 'single')
      const selectionMode: PracticeSelectionMode = validModes.has(rawMode)
        ? (rawMode as PracticeSelectionMode)
        : 'single'
      const rowKey = keyById.get(id)
      const rowChoices = sortCmsRows(
        payload.choices.filter((c) => String(c.practice_id) === id),
      ).map((c) => ({
        id: String(c.choice_id ?? ''),
        body: String(c.body ?? ''),
      }))

      return {
        id,
        selectionMode,
        prompt: String(row.prompt ?? ''),
        sourceText: typeof row.text_id === 'string' ? (textById.get(row.text_id) ?? null) : null,
        choices: rowChoices,
        correctChoiceIds: Array.isArray(rowKey?.correct_choice_ids)
          ? rowKey.correct_choice_ids.map((x) => String(x))
          : [],
        modelAnswer: String(rowKey?.model_answer ?? ''),
        explanation: String(rowKey?.explanation ?? ''),
        interactionData: parseInteractionData(row.interaction_data),
        answerSpec: parseAnswerSpec(rowKey?.answer_spec),
      }
    })
  }, [payload.answerKeys, payload.choices, payload.practice, payload.texts])

  const previewExam: AdminExamPreviewItem[] = useMemo(() => {
    const textById = new Map(toReligiousTexts(payload.texts).map((t) => [t.id, t]))
    const modelBySub = new Map(payload.modelAnswers.map((m) => [String(m.sub_question_id), m]))

    return sortCmsRows(
      payload.examQuestions.filter((q) => typeof q.status !== 'string' || q.status !== 'archived'),
    ).map((q) => {
      const qId = String(q.id)
      const subs = sortCmsRows(
        payload.examSubQuestions.filter((s) => String(s.question_id) === qId),
      ).map((sub, idx) => {
        const subId = String(sub.id)
        const modelRow = modelBySub.get(subId)
        const rawCrit = modelRow?.self_check_criteria ?? modelRow?.criteria
        return {
          id: subId,
          label: String(sub.label ?? String(idx + 1)),
          commandVerb: typeof sub.command_verb === 'string' ? sub.command_verb : null,
          prompt: String(sub.prompt ?? ''),
          modelAnswer: String(modelRow?.model_answer ?? ''),
          criteria: Array.isArray(rawCrit) ? rawCrit.map((x) => String(x)) : [],
        }
      })

      return {
        id: qId,
        kind: String(q.kind ?? 'bac'),
        year: typeof q.year === 'number' ? q.year : null,
        topic: typeof q.topic === 'string' ? q.topic : null,
        passage: typeof q.passage === 'string' ? q.passage : null,
        prompt: String(q.prompt ?? ''),
        methodologyTip: typeof q.methodology_tip === 'string' ? q.methodology_tip : null,
        sourceText: typeof q.text_id === 'string' ? (textById.get(q.text_id) ?? null) : null,
        subQuestions: subs,
      }
    })
  }, [payload.examQuestions, payload.examSubQuestions, payload.modelAnswers, payload.texts])

  return {
    mode,
    setMode,
    previewViewport,
    setPreviewViewport,
    previewPillar,
    setPreviewPillar,
    previewLesson,
    previewReview,
    previewPractice,
    previewExam,
  }
}
