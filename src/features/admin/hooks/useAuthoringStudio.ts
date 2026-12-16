import { useMemo, useState } from 'react'
import type { CmsRow } from '#/features/admin/components/cms/form-state'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  entityToWorkspaceTab,
  toContentTables,
  toDistinctionTables,
  toEnrichmentItems,
  toLessonBlocks,
  toLessonSections,
  toReligiousTexts,
} from '#/features/admin/logic/wysiwyg'
import type { LessonData } from '#/features/learning/components/LessonReader'
import { resolveMindmapNodeSummary } from '#/features/learning/logic/mindmap'
import type {
  MemorizationView,
  MindmapNodeView,
  UnitFlashcardView,
} from '#/features/learning/server/review.fns'

export type StudioMode = 'understand' | 'memorize' | 'practice' | 'exam' | 'reference' | 'preview'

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
  const [previewPillar, setPreviewPillar] = useState<'understand' | 'memorize'>('understand')

  const previewLesson: LessonData = useMemo(() => {
    return {
      unitId: unit.id,
      unitTitle: unit.title_ar,
      scope: `preview:${unit.id}`,
      officialUnitNumbers: unit.official_unit_numbers ?? [],
      objective: unit.learning_objective ?? null,
      videoUrl: unit.video_url ?? null,
      sections: toLessonSections(sections),
      blocks: toLessonBlocks(payload.blocks),
      memorization: payload.memorization.map((row) => ({
        id: String(row.id),
        body: String(row.body ?? ''),
        emphasis: [],
      })),
      tables: toContentTables(payload.tables),
      distinctionTables: toDistinctionTables(payload.distinctionTables),
      texts: toReligiousTexts(payload.texts),
      rules: toEnrichmentItems(payload.rules),
      benefits: toEnrichmentItems(payload.benefits),
      readingCompletedAt: null,
      completedSectionIds: [],
      lastItemId: null,
    }
  }, [payload, sections, unit])

  const previewReview = useMemo(() => {
    const mappedMem: Array<MemorizationView & { nodeIds: string[] }> = payload.memorization.map(
      (row) => ({
        id: String(row.id),
        title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : null,
        body: String(row.body ?? ''),
        isOfficialConceptual: row.is_official_conceptual !== false,
        hiddenPhrases: Array.isArray(row.hidden_phrases)
          ? row.hidden_phrases.map((p) => String(p ?? '')).filter(Boolean)
          : [],
        nodeIds: Array.isArray(row.node_ids) ? row.node_ids.map((x) => String(x)) : [],
      }),
    )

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

    const mindmapNodes: MindmapNodeView[] = payload.mindmapNodes.map((node) => {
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

    const unitFlashcards: UnitFlashcardView[] = payload.flashcards.map((card) => ({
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
  }, [
    payload.flashcards,
    payload.memorization,
    payload.mindmap,
    payload.mindmapNodes,
    unit.title_ar,
  ])

  return {
    mode,
    setMode,
    previewViewport,
    setPreviewViewport,
    previewPillar,
    setPreviewPillar,
    previewLesson,
    previewReview,
  }
}
