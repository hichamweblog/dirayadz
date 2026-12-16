import type {
  LessonBlock,
  LessonSection,
  ReligiousText,
} from '#/features/learning/server/lesson.fns'
import {
  CONTENT_STATUSES,
  type ContentRelationType,
  type ContentStatus,
  ELEMENT_TYPE_META,
  type ElementMetadata,
  isStudentVisibleStatus,
  LESSON_ELEMENT_TYPES,
  LESSON_STAGE_TYPES,
  type LessonElementType,
  type LessonStageType,
  ORIGIN_SOURCES,
  type OriginSource,
  PEDAGOGICAL_FOCUSES,
  type PedagogicalFocus,
  parseElementMetadata,
  recommendedStagesForArchetype,
  recommendUnitArchetype,
  STAGE_DISPLAY_MODES,
  type StageDisplayMode,
  type UnitArchetype,
} from './curriculum-model'

export type RawStageRow = {
  id: string
  unitId: string
  sectionId: string | null
  stageType: LessonStageType | string
  title: string
  goal: string
  displayMode: StageDisplayMode | string
  position: number
  isEnabled: boolean
  status: ContentStatus | string
}

export type RawElementBlockRow = {
  id: string
  unitId: string
  sectionId: string | null
  stageId: string | null
  kind: LessonBlock['kind']
  title: string | null
  elementType: LessonElementType | string
  pedagogicalFocus: PedagogicalFocus | string
  metadata: Record<string, unknown>
  originSource: OriginSource | string
  originRef: string | null
  verbatimLocked: boolean
  body: string
  emphasis: LessonBlock['emphasis']
  nodeIds: string[]
  position: number
  status: ContentStatus | string
}

export type RawRelationRow = {
  id: string
  unitId: string
  sourceType: string
  sourceId: string
  relationType: ContentRelationType | string
  targetType: string
  targetId: string
  note: string | null
}

export type LegacyTableInput = {
  id: string
  sectionId: string | null
  title: string
  header: string[]
  rows: string[][]
  nodeIds: string[]
  position: number
  status: string
}

export type LegacyDistinctionInput = {
  id: string
  sectionId: string | null
  title: string
  columns: string[]
  rows: string[][]
  goldenRule: string | null
  nodeIds: string[]
  position: number
  status: string
}

export type LegacyMemorizationInput = {
  id: string
  sectionId: string | null
  body: string
  nodeIds: string[]
  position: number
  status: string
}

export type LegacyEnrichmentInput = {
  id: string
  title: string
  body: string
  keywords: string[]
  position: number
}

export type AdapterSectionInput = LessonSection & {
  learningObjective?: string | null
  position?: number
}

export type AdapterTextInput = ReligiousText & {
  primaryNodeId?: string | null
  position?: number
}

export type StructuredLessonElement = {
  id: string
  unitId: string
  sectionId: string | null
  stageId: string
  elementType: LessonElementType
  title: string | null
  body: string
  pedagogicalFocus: PedagogicalFocus
  metadata: ElementMetadata
  originSource: OriginSource
  originRef: string | null
  verbatimLocked: boolean
  nodeIds: string[]
  status: ContentStatus
  linkedText: ReligiousText | null
  relationsOut: RawRelationRow[]
}

export type StructuredLessonStage = {
  id: string
  unitId: string
  sectionId: string | null
  stageType: LessonStageType
  title: string
  goal: string
  displayMode: StageDisplayMode
  position: number
  isEnabled: boolean
  status: ContentStatus
  elements: StructuredLessonElement[]
}

export type StructuredLessonView = {
  unitId: string
  titleAr: string
  learningObjective: string | null
  archetype: UnitArchetype
  isLegacyDerived: boolean
  stages: StructuredLessonStage[]
  sections: LessonSection[]
  skippedBannerIds: string[]
}

export type BuildStructuredLessonInput = {
  unit: {
    id: string
    titleAr: string
    learningObjective: string | null
    archetype?: UnitArchetype | string | null
    status: ContentStatus | string
  }
  sections: AdapterSectionInput[]
  stages: RawStageRow[]
  blocks: RawElementBlockRow[]
  relations: RawRelationRow[]
  memorization: LegacyMemorizationInput[]
  tables: LegacyTableInput[]
  distinctionTables: LegacyDistinctionInput[]
  texts: AdapterTextInput[]
  rules: LegacyEnrichmentInput[]
  benefits: LegacyEnrichmentInput[]
  includeUnpublished: boolean
}

const GENERIC_SECTION_TITLE_PREFIXES = [
  'القسم الأول:',
  'القسم الثاني:',
  'القسم الثالث:',
  'القسم الرابع:',
  'جدول بدون عنوان',
  'بدون عنوان',
]

export function isDocxCoverBannerBlock(
  block: Pick<RawElementBlockRow, 'id' | 'kind' | 'body'>,
): boolean {
  if (block.kind !== 'introduction') return false
  const body = block.body ?? ''
  return (
    (block.id.endsWith('-INTRO') &&
      (body.includes('بكالوريا الجزائر') || body.includes('المستوى:'))) ||
    (body.includes('العلوم الإسلامية • بكالوريا الجزائر') && body.includes('01 افهم'))
  )
}

export function inferCleanTableTitle(rawTitle: string, headers: readonly string[]): string {
  const trimmed = rawTitle.trim()
  const isGeneric =
    trimmed.length === 0 ||
    GENERIC_SECTION_TITLE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))
  if (!isGeneric) return trimmed

  const cleanHeaders = headers
    .map((header) => header.replace(/^(أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً)\s*[:：]\s*/u, '').trim())
    .filter((header) => header.length > 0)
  if (cleanHeaders.length >= 2) return `${cleanHeaders[0]} ← ${cleanHeaders[1]}`
  if (cleanHeaders.length === 1) return cleanHeaders[0]
  return 'جدول تنظيمي'
}

function asStatus(value: string): ContentStatus {
  return (CONTENT_STATUSES as readonly string[]).includes(value)
    ? (value as ContentStatus)
    : 'published'
}

function asElementType(value: string, legacyKind: LessonBlock['kind']): LessonElementType {
  if ((LESSON_ELEMENT_TYPES as readonly string[]).includes(value)) {
    return value as LessonElementType
  }
  if (legacyKind === 'introduction') return 'starter'
  if (legacyKind === 'methodology') return 'bac_methodology'
  if (legacyKind === 'memorization') return 'summary'
  return 'explanation'
}

function asStageType(value: string): LessonStageType {
  return (LESSON_STAGE_TYPES as readonly string[]).includes(value)
    ? (value as LessonStageType)
    : 'understand'
}

function asDisplayMode(value: string): StageDisplayMode {
  return (STAGE_DISPLAY_MODES as readonly string[]).includes(value)
    ? (value as StageDisplayMode)
    : 'guided_cards'
}

function asFocus(value: string, elementType: LessonElementType): PedagogicalFocus {
  if ((PEDAGOGICAL_FOCUSES as readonly string[]).includes(value)) {
    return value as PedagogicalFocus
  }
  return ELEMENT_TYPE_META[elementType].defaultFocus
}

function asOrigin(value: string): OriginSource {
  return (ORIGIN_SOURCES as readonly string[]).includes(value)
    ? (value as OriginSource)
    : 'json_sot'
}

function inferLegacyBlockTypeAndMeta(block: RawElementBlockRow): {
  elementType: LessonElementType
  title: string | null
  metadata: ElementMetadata
  pedagogicalFocus: PedagogicalFocus
} {
  const existingType = asElementType(block.elementType, block.kind)
  const parsedExisting = parseElementMetadata(existingType, block.metadata)
  const trimmed = block.body.trim()
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const firstLine = lines[0] ?? null

  if (existingType !== 'explanation' || Object.keys(parsedExisting).length > 0) {
    return {
      elementType: existingType,
      title: block.title ?? (firstLine && firstLine.length <= 90 ? firstLine : null),
      metadata: parsedExisting,
      pedagogicalFocus: asFocus(block.pedagogicalFocus, existingType),
    }
  }

  if (
    block.id.endsWith('-BLK-001') ||
    trimmed.startsWith('مدخل منهجي') ||
    trimmed.startsWith('مدخل تصوري')
  ) {
    return {
      elementType: 'starter',
      title: block.title ?? firstLine ?? 'مدخل منهجي للدرس',
      metadata: { roadmapPoints: lines.slice(1, 5) },
      pedagogicalFocus: 'understand',
    }
  }

  if (
    trimmed.startsWith('-فائدة') ||
    trimmed.startsWith('- فائدة') ||
    trimmed.startsWith('فائدة:')
  ) {
    return {
      elementType: 'ruling_benefit',
      title: block.title ?? (firstLine?.replace(/^-?\s*فائدة\s*[:：]?\s*/u, '') || 'فائدة منهجية'),
      metadata: { subtype: 'benefit' },
      pedagogicalFocus: 'deduce',
    }
  }

  const hasKeywordsHeader = lines.some((l) => l.includes('الكلمات المفتاحية في السندات'))
  const hasSimplified = lines.find((l) => l.includes('كيف يفهمها الطالب؟'))
  const hasDefinitionMarkers =
    (trimmed.includes('لغة') && trimmed.includes('اصطلاح')) || firstLine?.includes('تعريف ')

  if (hasDefinitionMarkers) {
    const simplified = hasSimplified
      ? hasSimplified.replace(/^.*?كيف يفهمها الطالب؟\s*/u, '').trim()
      : undefined
    return {
      elementType: 'concept_definition',
      title: block.title ?? firstLine,
      metadata: {
        ...(simplified ? { simplifiedExplanation: simplified } : {}),
        ...(hasKeywordsHeader ? { keywords: extractKeywordsCue(lines) } : {}),
      },
      pedagogicalFocus: 'memorize',
    }
  }

  return {
    elementType: 'explanation',
    title: block.title ?? (firstLine && firstLine.length <= 90 ? firstLine : null),
    metadata: {
      ...(hasSimplified
        ? { simplifiedExplanation: hasSimplified.replace(/^.*?كيف يفهمها الطالب؟\s*/u, '').trim() }
        : {}),
      ...(hasKeywordsHeader ? { keywords: extractKeywordsCue(lines) } : {}),
    },
    pedagogicalFocus: asFocus(block.pedagogicalFocus, 'explanation'),
  }
}

function extractKeywordsCue(lines: readonly string[]): string[] {
  const line = lines.find((l) => l.includes('الكلمات المفتاحية في السندات'))
  if (!line) return []
  const match = /\(([^)]+)\)/.exec(line)
  if (!match) return []
  return match[1]
    .split(/[،,]/u)
    .map((s) => s.replace(/\.\.\./g, '').trim())
    .filter(Boolean)
}

function resolveInferenceFromRelations(
  blockId: string,
  metadata: ElementMetadata,
  relations: readonly RawRelationRow[],
): { textId: string | null; inferenceAspect: string | undefined } {
  if (metadata.textId) {
    return { textId: metadata.textId, inferenceAspect: metadata.inferenceAspect }
  }
  const rel = relations.find(
    (r) =>
      r.sourceType === 'lesson_block' &&
      r.sourceId === blockId &&
      r.relationType === 'infers_from' &&
      r.targetType === 'religious_text',
  )
  return {
    textId: rel?.targetId ?? null,
    inferenceAspect: metadata.inferenceAspect ?? rel?.note ?? undefined,
  }
}

export function buildStructuredLesson(input: BuildStructuredLessonInput): StructuredLessonView {
  const archetype: UnitArchetype =
    input.unit.archetype &&
    ['conceptual_aqidah', 'scriptural_analysis', 'usuli_legislative', 'applied_fiqh'].includes(
      input.unit.archetype,
    )
      ? (input.unit.archetype as UnitArchetype)
      : recommendUnitArchetype(input.unit.id)

  const textById = new Map(input.texts.map((text) => [text.id, text]))
  const skippedBannerIds: string[] = []

  const visibleBlocks = input.blocks.filter((block) => {
    if (isDocxCoverBannerBlock(block)) {
      skippedBannerIds.push(block.id)
      return false
    }
    return input.includeUnpublished || isStudentVisibleStatus(block.status)
  })

  const visibleStages = input.stages
    .filter(
      (stage) =>
        input.includeUnpublished || (stage.isEnabled && isStudentVisibleStatus(stage.status)),
    )
    .sort((a, b) => a.position - b.position)

  if (visibleStages.length > 0) {
    const stages: StructuredLessonStage[] = visibleStages.map((stage) => {
      const stageElements = visibleBlocks
        .filter((block) => block.stageId === stage.id)
        .sort((a, b) => a.position - b.position)
        .map((block) => toStructuredElement(block, stage.id, textById, input.relations))

      return {
        id: stage.id,
        unitId: stage.unitId,
        sectionId: stage.sectionId,
        stageType: asStageType(stage.stageType),
        title: stage.title,
        goal: stage.goal,
        displayMode: asDisplayMode(stage.displayMode),
        position: stage.position,
        isEnabled: stage.isEnabled,
        status: asStatus(stage.status),
        elements: stageElements,
      }
    })

    const orphanBlocks = visibleBlocks.filter(
      (block) => !block.stageId || !visibleStages.some((st) => st.id === block.stageId),
    )
    if (orphanBlocks.length > 0 && stages.length > 0) {
      const fallbackStage = stages.find((s) => s.stageType === 'understand') ?? stages[0]
      for (const block of orphanBlocks) {
        fallbackStage.elements.push(
          toStructuredElement(block, fallbackStage.id, textById, input.relations),
        )
      }
    }

    return {
      unitId: input.unit.id,
      titleAr: input.unit.titleAr,
      learningObjective: input.unit.learningObjective,
      archetype,
      isLegacyDerived: false,
      stages,
      sections: input.sections,
      skippedBannerIds,
    }
  }

  // Legacy adaptive path (zero DB loss, clean progressive stages)
  const plan = recommendedStagesForArchetype(archetype)
  const stageBuckets = new Map<LessonStageType, StructuredLessonStage>()
  plan.forEach((entry, index) => {
    stageBuckets.set(entry.stageType, {
      id: `${input.unit.id}-LEGACY-${entry.stageType.toUpperCase()}`,
      unitId: input.unit.id,
      sectionId: null,
      stageType: entry.stageType,
      title: entry.title,
      goal: entry.goal,
      displayMode: entry.displayMode,
      position: index,
      isEnabled: true,
      status: asStatus(input.unit.status),
      elements: [],
    })
  })

  const getBucket = (type: LessonStageType): StructuredLessonStage => {
    const existing = stageBuckets.get(type)
    if (existing) return existing
    const fallback: StructuredLessonStage = {
      id: `${input.unit.id}-LEGACY-${type.toUpperCase()}`,
      unitId: input.unit.id,
      sectionId: null,
      stageType: type,
      title: type,
      goal: '',
      displayMode: 'guided_cards',
      position: stageBuckets.size,
      isEnabled: true,
      status: asStatus(input.unit.status),
      elements: [],
    }
    stageBuckets.set(type, fallback)
    return fallback
  }

  if (input.unit.learningObjective) {
    getBucket('explore').elements.push({
      id: `${input.unit.id}-OBJ-STARTER`,
      unitId: input.unit.id,
      sectionId: null,
      stageId: getBucket('explore').id,
      elementType: 'starter',
      title: 'الهدف العام من الوحدة',
      body: input.unit.learningObjective,
      pedagogicalFocus: 'understand',
      metadata: { roadmapPoints: input.sections.map((s) => s.title) },
      originSource: 'json_sot',
      originRef: input.unit.id,
      verbatimLocked: false,
      nodeIds: [],
      status: 'published',
      linkedText: null,
      relationsOut: [],
    })
  }

  const placedTextIds = new Set<string>()
  for (const block of [...visibleBlocks].sort((a, b) => a.position - b.position)) {
    const inferred = inferLegacyBlockTypeAndMeta(block)
    const targetStageType: LessonStageType =
      inferred.elementType === 'starter'
        ? 'explore'
        : inferred.elementType === 'bac_methodology' || inferred.elementType === 'keywords_cue'
          ? 'bac_method'
          : inferred.elementType === 'summary' || inferred.elementType === 'recall_check'
            ? 'retain'
            : inferred.elementType === 'comparison'
              ? 'organize'
              : 'understand'

    const stage = getBucket(targetStageType)
    const { textId, inferenceAspect } = resolveInferenceFromRelations(
      block.id,
      inferred.metadata,
      input.relations,
    )
    const linkedText = textId ? (textById.get(textId) ?? null) : null
    if (linkedText) placedTextIds.add(linkedText.id)

    stage.elements.push({
      id: block.id,
      unitId: block.unitId,
      sectionId: block.sectionId,
      stageId: stage.id,
      elementType: inferred.elementType,
      title: inferred.title,
      body: block.body,
      pedagogicalFocus: inferred.pedagogicalFocus,
      metadata: inferenceAspect ? { ...inferred.metadata, inferenceAspect } : inferred.metadata,
      originSource: asOrigin(block.originSource),
      originRef: block.originRef ?? block.id,
      verbatimLocked: block.verbatimLocked,
      nodeIds: block.nodeIds,
      status: asStatus(block.status),
      linkedText,
      relationsOut: input.relations.filter((r) => r.sourceId === block.id),
    })

    // Inline scriptural evidence matched via knowledge node for smooth contextual learning
    const matchingText = input.texts.find(
      (t) =>
        !placedTextIds.has(t.id) &&
        typeof t.primaryNodeId === 'string' &&
        block.nodeIds.includes(t.primaryNodeId),
    )
    if (matchingText) {
      placedTextIds.add(matchingText.id)
      stage.elements.push({
        id: `${matchingText.id}-CTX`,
        unitId: input.unit.id,
        sectionId: block.sectionId,
        stageId: stage.id,
        elementType: 'scriptural_evidence',
        title: matchingText.kind === 'quran' ? 'دليل قرآني موثّق' : 'دليل نبوي موثّق',
        body: matchingText.body,
        pedagogicalFocus: 'memorize',
        metadata: {
          textId: matchingText.id,
          inferenceAspect: block.title ?? inferred.title ?? '',
        },
        originSource: 'json_sot',
        originRef: matchingText.id,
        verbatimLocked: true,
        nodeIds: matchingText.primaryNodeId ? [matchingText.primaryNodeId] : [],
        status: 'published',
        linkedText: matchingText,
        relationsOut: [],
      })
    }
  }

  for (const text of input.texts) {
    if (placedTextIds.has(text.id)) continue
    const understand = getBucket('understand')
    understand.elements.push({
      id: `${text.id}-CTX`,
      unitId: input.unit.id,
      sectionId: null,
      stageId: understand.id,
      elementType: 'scriptural_evidence',
      title: text.kind === 'quran' ? 'شاهد قرآني من الوحدة' : 'شاهد حديثي من الوحدة',
      body: text.body,
      pedagogicalFocus: 'memorize',
      metadata: { textId: text.id },
      originSource: 'json_sot',
      originRef: text.id,
      verbatimLocked: true,
      nodeIds: text.primaryNodeId ? [text.primaryNodeId] : [],
      status: 'published',
      linkedText: text,
      relationsOut: [],
    })
  }

  const visibleTables = input.tables.filter(
    (t) => input.includeUnpublished || isStudentVisibleStatus(t.status),
  )
  for (const table of visibleTables) {
    const organize = getBucket('organize')
    organize.elements.push({
      id: table.id,
      unitId: input.unit.id,
      sectionId: table.sectionId,
      stageId: organize.id,
      elementType: 'comparison',
      title: inferCleanTableTitle(table.title, table.header),
      body: '',
      pedagogicalFocus: 'understand',
      metadata: { tableId: table.id, headers: table.header, rows: table.rows },
      originSource: 'json_sot',
      originRef: table.id,
      verbatimLocked: false,
      nodeIds: table.nodeIds,
      status: asStatus(table.status),
      linkedText: null,
      relationsOut: [],
    })
  }

  const visibleDistinctions = input.distinctionTables.filter(
    (d) => input.includeUnpublished || isStudentVisibleStatus(d.status),
  )
  for (const dist of visibleDistinctions) {
    const organize = getBucket('organize')
    organize.elements.push({
      id: dist.id,
      unitId: input.unit.id,
      sectionId: dist.sectionId,
      stageId: organize.id,
      elementType: 'comparison',
      title: dist.title,
      body: dist.goldenRule ?? '',
      pedagogicalFocus: 'deduce',
      metadata: {
        tableId: dist.id,
        headers: dist.columns,
        rows: dist.rows,
        goldenRule: dist.goldenRule ?? undefined,
      },
      originSource: 'json_sot',
      originRef: dist.id,
      verbatimLocked: false,
      nodeIds: dist.nodeIds,
      status: asStatus(dist.status),
      linkedText: null,
      relationsOut: [],
    })
  }

  const visibleMem = input.memorization.filter(
    (m) => input.includeUnpublished || isStudentVisibleStatus(m.status),
  )
  for (const mem of visibleMem) {
    const retain = getBucket('retain')
    const lines = mem.body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    retain.elements.push({
      id: mem.id,
      unitId: input.unit.id,
      sectionId: mem.sectionId,
      stageId: retain.id,
      elementType: 'summary',
      title: lines[0] ?? 'ملخص الحفظ',
      body: mem.body,
      pedagogicalFocus: 'memorize',
      metadata: { points: lines },
      originSource: 'docx_s2',
      originRef: mem.id,
      verbatimLocked: false,
      nodeIds: mem.nodeIds,
      status: asStatus(mem.status),
      linkedText: null,
      relationsOut: [],
    })
  }

  for (const rule of input.rules) {
    const bac = getBucket('bac_method')
    bac.elements.push({
      id: rule.id,
      unitId: input.unit.id,
      sectionId: null,
      stageId: bac.id,
      elementType: 'ruling_benefit',
      title: rule.title,
      body: rule.body,
      pedagogicalFocus: 'deduce',
      metadata: { subtype: 'method_rule', keywords: rule.keywords },
      originSource: 'json_sot',
      originRef: rule.id,
      verbatimLocked: false,
      nodeIds: [],
      status: 'published',
      linkedText: null,
      relationsOut: [],
    })
  }

  for (const benefit of input.benefits) {
    const understand = getBucket('understand')
    understand.elements.push({
      id: benefit.id,
      unitId: input.unit.id,
      sectionId: null,
      stageId: understand.id,
      elementType: 'ruling_benefit',
      title: benefit.title,
      body: benefit.body,
      pedagogicalFocus: 'deduce',
      metadata: { subtype: 'benefit', keywords: benefit.keywords },
      originSource: 'json_sot',
      originRef: benefit.id,
      verbatimLocked: false,
      nodeIds: [],
      status: 'published',
      linkedText: null,
      relationsOut: [],
    })
  }

  const nonEmptyStages = [...stageBuckets.values()].filter((stage) => stage.elements.length > 0)

  return {
    unitId: input.unit.id,
    titleAr: input.unit.titleAr,
    learningObjective: input.unit.learningObjective,
    archetype,
    isLegacyDerived: true,
    stages: nonEmptyStages,
    sections: input.sections,
    skippedBannerIds,
  }
}

function toStructuredElement(
  block: RawElementBlockRow,
  stageId: string,
  textById: Map<string, ReligiousText>,
  relations: readonly RawRelationRow[],
): StructuredLessonElement {
  const elementType = asElementType(block.elementType, block.kind)
  const metadata = parseElementMetadata(elementType, block.metadata)
  const { textId, inferenceAspect } = resolveInferenceFromRelations(block.id, metadata, relations)
  return {
    id: block.id,
    unitId: block.unitId,
    sectionId: block.sectionId,
    stageId,
    elementType,
    title: block.title,
    body: block.body,
    pedagogicalFocus: asFocus(block.pedagogicalFocus, elementType),
    metadata: inferenceAspect ? { ...metadata, inferenceAspect } : metadata,
    originSource: asOrigin(block.originSource),
    originRef: block.originRef,
    verbatimLocked: block.verbatimLocked,
    nodeIds: block.nodeIds,
    status: asStatus(block.status),
    linkedText: textId ? (textById.get(textId) ?? null) : null,
    relationsOut: relations.filter((r) => r.sourceId === block.id),
  }
}
