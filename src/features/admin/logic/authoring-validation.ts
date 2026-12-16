import {
  type ContentStatus,
  isStudentVisibleStatus,
  LESSON_ELEMENT_TYPES,
  type LessonElementType,
  type LessonStageType,
  ORIGIN_SOURCES,
  type OriginSource,
  type PedagogicalFocus,
  parseElementMetadata,
  type StageDisplayMode,
  type UnitArchetype,
} from '#/features/learning/logic/curriculum-model'

export type AuthoringStageInput = {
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

export type AuthoringElementInput = {
  id: string
  unitId: string
  sectionId: string | null
  stageId: string | null
  elementType: LessonElementType | string
  title: string | null
  body: string
  pedagogicalFocus: PedagogicalFocus | string
  metadata: Record<string, unknown>
  originSource: OriginSource | string
  originRef: string | null
  verbatimLocked: boolean
  nodeIds: string[]
  position: number
  status: ContentStatus | string
}

export type AuthoringRelationInput = {
  id: string
  unitId: string
  sourceType: string
  sourceId: string
  relationType: string
  targetType: string
  targetId: string
}

export type AuthoringUnitSnapshot = {
  unit: {
    id: string
    titleAr: string
    archetype: UnitArchetype | string
    status: ContentStatus | string
  }
  sections: Array<{ id: string; title: string; position: number }>
  stages: AuthoringStageInput[]
  elements: AuthoringElementInput[]
  relations: AuthoringRelationInput[]
  textIds: string[]
  nodeIds: string[]
}

export type ValidationIssueCode =
  | 'MISSING_UNIT'
  | 'INVALID_ELEMENT_TYPE'
  | 'INVALID_ORDER'
  | 'BROKEN_RELATION'
  | 'MISSING_REQUIRED_FIELD'
  | 'MISSING_PROVENANCE'
  | 'UNVERIFIED_AI_ORIGIN'

export type ValidationIssue = {
  code: ValidationIssueCode
  severity: 'error' | 'warning'
  entityType: 'unit' | 'stage' | 'element' | 'relation'
  entityId: string
  messageAr: string
}

export type AuthoringValidationReport = {
  errors: ValidationIssue[]
  warnings: ValidationIssue[]
  canPublish: boolean
}

export function validateAuthoringUnit(snapshot: AuthoringUnitSnapshot): AuthoringValidationReport {
  const errors: ValidationIssue[] = []
  const warnings: ValidationIssue[] = []

  const unitId = snapshot.unit.id.trim()
  const sectionIds = new Set(snapshot.sections.map((s) => s.id))
  const stageIds = new Set(snapshot.stages.map((st) => st.id))
  const elementIds = new Set(snapshot.elements.map((el) => el.id))
  const textIds = new Set(snapshot.textIds)
  const nodeIds = new Set(snapshot.nodeIds)

  const seenStagePositions = new Set<number>()
  for (const stage of snapshot.stages) {
    if (stage.unitId.trim() !== unitId || unitId.length === 0) {
      errors.push({
        code: 'MISSING_UNIT',
        severity: 'error',
        entityType: 'stage',
        entityId: stage.id,
        messageAr: 'المرحلة غير مرتبطة بوحدة صالحة.',
      })
    }
    if (stage.position < 0 || seenStagePositions.has(stage.position)) {
      errors.push({
        code: 'INVALID_ORDER',
        severity: 'error',
        entityType: 'stage',
        entityId: stage.id,
        messageAr: `ترتيب المرحلة "${stage.title}" غير صالح أو مكرر.`,
      })
    }
    seenStagePositions.add(stage.position)
    if (stage.sectionId && !sectionIds.has(stage.sectionId)) {
      errors.push({
        code: 'BROKEN_RELATION',
        severity: 'error',
        entityType: 'stage',
        entityId: stage.id,
        messageAr: `المرحلة "${stage.title}" مرتبطة بمحور غير موجود.`,
      })
    }
  }

  for (const el of snapshot.elements) {
    if (el.unitId.trim().length === 0 || el.unitId !== unitId) {
      errors.push({
        code: 'MISSING_UNIT',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'العنصر غير مرتبط بالوحدة الصحيحة.',
      })
    }
    if (!(LESSON_ELEMENT_TYPES as readonly string[]).includes(el.elementType)) {
      errors.push({
        code: 'INVALID_ELEMENT_TYPE',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'نوع العنصر التعليمي غير معرف.',
      })
      continue
    }
    if (el.position < 0 || !Number.isInteger(el.position)) {
      errors.push({
        code: 'INVALID_ORDER',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'ترتيب العنصر يجب أن يكون عددًا صحيحًا غير سالب.',
      })
    }
    if (el.sectionId && !sectionIds.has(el.sectionId)) {
      errors.push({
        code: 'BROKEN_RELATION',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'العنصر يشير إلى محور غير موجود.',
      })
    }
    if (el.stageId && snapshot.stages.length > 0 && !stageIds.has(el.stageId)) {
      errors.push({
        code: 'BROKEN_RELATION',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'العنصر يشير إلى مرحلة تعليمية محذوفة أو غير موجودة.',
      })
    }

    for (const nodeId of el.nodeIds) {
      if (!nodeIds.has(nodeId)) {
        errors.push({
          code: 'BROKEN_RELATION',
          severity: 'error',
          entityType: 'element',
          entityId: el.id,
          messageAr: `العقدة المعرفية (${nodeId}) المرتبطة بالعنصر غير موجودة.`,
        })
      }
    }

    if (!(ORIGIN_SOURCES as readonly string[]).includes(el.originSource)) {
      errors.push({
        code: 'MISSING_PROVENANCE',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'مصدر العنصر العلمي مفقود.',
      })
    } else if (el.originSource === 'ai_suggested') {
      warnings.push({
        code: 'UNVERIFIED_AI_ORIGIN',
        severity: 'warning',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'عنصر مقترح آليًا — يُرجى مراجعة السند العلمي واعتماده.',
      })
    }

    const type = el.elementType as LessonElementType
    const meta = parseElementMetadata(type, el.metadata)
    validateTypeSpecificFields(el, type, meta, textIds, errors, warnings)
  }

  const idSetForType = (kind: string): Set<string> | null => {
    if (kind === 'lesson_block') return elementIds
    if (kind === 'lesson_stage') return stageIds
    if (kind === 'religious_text') return textIds
    if (kind === 'knowledge_node') return nodeIds
    return null
  }

  for (const rel of snapshot.relations) {
    const srcSet = idSetForType(rel.sourceType)
    const tgtSet = idSetForType(rel.targetType)
    if ((srcSet && !srcSet.has(rel.sourceId)) || (tgtSet && !tgtSet.has(rel.targetId))) {
      errors.push({
        code: 'BROKEN_RELATION',
        severity: 'error',
        entityType: 'relation',
        entityId: rel.id,
        messageAr: 'علاقة علمية مكسورة تشير إلى عنصر غير موجود في الوحدة.',
      })
    }
  }

  return {
    errors,
    warnings,
    canPublish: errors.length === 0,
  }
}

function validateTypeSpecificFields(
  el: AuthoringElementInput,
  type: LessonElementType,
  meta: ReturnType<typeof parseElementMetadata>,
  textIds: Set<string>,
  errors: ValidationIssue[],
  warnings: ValidationIssue[],
): void {
  const body = el.body.trim()

  if (type === 'concept_definition') {
    const hasDef = body.length > 0 || (meta.technicalDefinition?.trim().length ?? 0) > 0
    if (!hasDef) {
      errors.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'عنصر «مفهوم وتعريف» يتطلب نص التعريف الاصطلاحي على الأقل.',
      })
    }
    return
  }

  if (type === 'scriptural_evidence') {
    const tid = meta.textId?.trim() ?? ''
    if (tid.length === 0 || (textIds.size > 0 && !textIds.has(tid))) {
      errors.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'عنصر «دليل شرعي» يجب ربطه بنص شرعي موثّق في الوحدة.',
      })
    }
    if ((meta.inferenceAspect?.trim().length ?? 0) === 0) {
      warnings.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'warning',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'يُستحسن كتابة «وجه الاستدلال» للدليل الشرعي.',
      })
    }
    return
  }

  if (type === 'comparison') {
    const hasHeaders = (meta.headers?.length ?? 0) >= 2
    const hasRows = (meta.rows?.length ?? 0) >= 1
    if (!hasHeaders || !hasRows) {
      errors.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'عنصر «مقارنة وتمييز» يحتاج عمودين وصفًا واحدًا على الأقل.',
      })
    }
    return
  }

  if (type === 'summary') {
    const hasPoints = (meta.points?.length ?? 0) > 0 || body.length > 0
    if (!hasPoints) {
      errors.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'عنصر «خلاصة» لا يمكن حفظه فارغًا.',
      })
    }
    return
  }

  if (type === 'recall_check') {
    if ((meta.prompt?.trim().length ?? 0) === 0 && body.length === 0) {
      errors.push({
        code: 'MISSING_REQUIRED_FIELD',
        severity: 'error',
        entityType: 'element',
        entityId: el.id,
        messageAr: 'سؤال الاسترجاع النشط يتطلب نص السؤال والإجابة المتوقعة.',
      })
    }
    return
  }

  if (body.length === 0 && (meta.question?.trim().length ?? 0) === 0) {
    errors.push({
      code: 'MISSING_REQUIRED_FIELD',
      severity: 'error',
      entityType: 'element',
      entityId: el.id,
      messageAr: 'محتوى العنصر التعليمي مطلوب.',
    })
  }
}

export function assertStudentPayloadSafe<T extends { id: string; status: string }>(
  items: readonly T[],
): T[] {
  for (const item of items) {
    if (!isStudentVisibleStatus(item.status)) {
      throw new Error(`STUDENT_UNPUBLISHED_LEAK:${item.id}:${item.status}`)
    }
  }
  return [...items]
}
