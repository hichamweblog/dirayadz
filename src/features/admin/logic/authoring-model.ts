import {
  type ContentStatus,
  type LessonElementType,
  type LessonStageType,
  type OriginSource,
  type PedagogicalFocus,
  recommendedStagesForArchetype,
  recommendUnitArchetype,
  type StageDisplayMode,
  type UnitArchetype,
} from '#/features/learning/logic/curriculum-model'
import {
  type BuildStructuredLessonInput,
  buildStructuredLesson,
  type RawElementBlockRow,
  type RawRelationRow,
  type RawStageRow,
} from '#/features/learning/logic/legacy-adapter'
import type {
  AuthoringElementInput,
  AuthoringRelationInput,
  AuthoringStageInput,
  AuthoringUnitSnapshot,
} from './authoring-validation'

export type AuthoringSectionRow = {
  id: string
  title: string
  intro: string | null
  learningObjective: string | null
  position: number
}

export type AuthoringWorkspaceModel = {
  snapshot: AuthoringUnitSnapshot
  sections: AuthoringSectionRow[]
  stages: AuthoringStageInput[]
  elements: AuthoringElementInput[]
  relations: AuthoringRelationInput[]
  isLegacyDerived: boolean
}

export function reorderIds(
  ids: readonly string[],
  movingId: string,
  directionOrIndex: 'up' | 'down' | number,
): string[] {
  const index = ids.indexOf(movingId)
  if (index === -1) return [...ids]

  const targetIndex =
    directionOrIndex === 'up'
      ? Math.max(0, index - 1)
      : directionOrIndex === 'down'
        ? Math.min(ids.length - 1, index + 1)
        : Math.max(0, Math.min(ids.length - 1, directionOrIndex))

  if (targetIndex === index) return [...ids]
  const next = [...ids]
  const [item] = next.splice(index, 1)
  next.splice(targetIndex, 0, item)
  return next
}

export function buildAuthoringWorkspaceModel(
  input: BuildStructuredLessonInput & {
    nodes: Array<{ id: string; title: string }>
    sectionObjectives?: Record<string, string | null>
  },
): AuthoringWorkspaceModel {
  const structured = buildStructuredLesson({
    ...input,
    includeUnpublished: true,
  })

  const rawStageMap = new Map(input.stages.map((st) => [st.id, st]))
  const rawBlockMap = new Map(input.blocks.map((b) => [b.id, b]))

  const stages: AuthoringStageInput[] =
    input.stages.length > 0
      ? [...input.stages]
          .sort((a, b) => a.position - b.position)
          .map((st) => ({
            id: st.id,
            unitId: st.unitId,
            sectionId: st.sectionId,
            stageType: st.stageType as LessonStageType,
            title: st.title,
            goal: st.goal,
            displayMode: st.displayMode as StageDisplayMode,
            position: st.position,
            isEnabled: st.isEnabled,
            status: st.status as ContentStatus,
          }))
      : structured.stages.map((st, idx) => ({
          id: st.id,
          unitId: st.unitId,
          sectionId: st.sectionId,
          stageType: st.stageType,
          title: st.title,
          goal: st.goal,
          displayMode: st.displayMode,
          position: idx,
          isEnabled: st.isEnabled,
          status: st.status,
        }))

  const elements: AuthoringElementInput[] = []
  if (input.stages.length > 0) {
    let fallbackPos = 0
    for (const block of [...input.blocks].sort((a, b) => a.position - b.position)) {
      elements.push({
        id: block.id,
        unitId: block.unitId,
        sectionId: block.sectionId,
        stageId: block.stageId ?? stages[0]?.id ?? null,
        elementType: block.elementType as LessonElementType,
        title: block.title,
        body: block.body,
        pedagogicalFocus: block.pedagogicalFocus as PedagogicalFocus,
        metadata: block.metadata,
        originSource: block.originSource as OriginSource,
        originRef: block.originRef,
        verbatimLocked: block.verbatimLocked,
        nodeIds: block.nodeIds,
        position: block.position ?? fallbackPos++,
        status: block.status as ContentStatus,
      })
    }
  } else {
    let pos = 0
    for (const st of structured.stages) {
      for (const el of st.elements) {
        const rawBlock = rawBlockMap.get(el.id)
        elements.push({
          id: el.id,
          unitId: el.unitId,
          sectionId: el.sectionId,
          stageId: rawBlock?.stageId ?? st.id,
          elementType: el.elementType,
          title: el.title,
          body: el.body,
          pedagogicalFocus: el.pedagogicalFocus,
          metadata: el.metadata as Record<string, unknown>,
          originSource: el.originSource,
          originRef: el.originRef,
          verbatimLocked: el.verbatimLocked,
          nodeIds: el.nodeIds,
          position: pos++,
          status: el.status,
        })
      }
    }
  }

  // Ensure explicitly configured stages from DB still retain their exact order
  for (const st of stages) {
    const raw = rawStageMap.get(st.id)
    if (raw) st.position = raw.position
  }

  const sections: AuthoringSectionRow[] = input.sections.map((sec, idx) => ({
    id: sec.id,
    title: sec.title,
    intro: sec.intro,
    learningObjective: input.sectionObjectives?.[sec.id] ?? null,
    position: idx,
  }))

  const relations: AuthoringRelationInput[] = input.relations.map((rel) => ({
    id: rel.id,
    unitId: rel.unitId,
    sourceType: rel.sourceType,
    sourceId: rel.sourceId,
    relationType: rel.relationType,
    targetType: rel.targetType,
    targetId: rel.targetId,
  }))

  const snapshot: AuthoringUnitSnapshot = {
    unit: {
      id: input.unit.id,
      titleAr: input.unit.titleAr,
      archetype:
        (input.unit.archetype as UnitArchetype | undefined) ??
        recommendUnitArchetype(input.unit.id),
      status: input.unit.status,
    },
    sections: sections.map((s) => ({ id: s.id, title: s.title, position: s.position })),
    stages,
    elements,
    relations,
    textIds: input.texts.map((t) => t.id),
    nodeIds: input.nodes.map((n) => n.id),
  }

  return {
    snapshot,
    sections,
    stages,
    elements,
    relations,
    isLegacyDerived: structured.isLegacyDerived,
  }
}

export function createRecommendedStageScaffold(
  unitId: string,
  archetype: UnitArchetype,
  existingStagesCount: number,
): RawStageRow[] {
  return recommendedStagesForArchetype(archetype).map((plan, idx) => ({
    id: `${unitId}-STG-${plan.stageType.toUpperCase()}`,
    unitId,
    sectionId: null,
    stageType: plan.stageType,
    title: plan.title,
    goal: plan.goal,
    displayMode: plan.displayMode,
    position: existingStagesCount + idx,
    isEnabled: true,
    status: 'draft',
  }))
}

export function serializeElementPayloadForSave(
  el: AuthoringElementInput,
  kindMap: Record<LessonElementType, 'introduction' | 'narrative' | 'memorization' | 'methodology'>,
) {
  const type = el.elementType as LessonElementType
  return {
    kind: kindMap[type] ?? 'narrative',
    sectionId: el.sectionId,
    stageId: el.stageId,
    title: el.title,
    elementType: type,
    pedagogicalFocus: el.pedagogicalFocus,
    metadata: el.metadata,
    originSource: el.originSource,
    originRef: el.originRef,
    verbatimLocked: el.verbatimLocked,
    nodeIds: el.nodeIds,
    body: el.body,
    position: el.position,
    status: el.status,
  }
}

export type RawAuthoringBundle = {
  stages: RawStageRow[]
  blocks: RawElementBlockRow[]
  relations: RawRelationRow[]
}
