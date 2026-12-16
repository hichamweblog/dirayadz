import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { CMS_ENTITIES, CMS_TABLE_BY_ENTITY } from '#/features/admin/logic/cms'
import { formatRevisionPreview } from '#/features/admin/logic/revision-preview'
import {
  CONTENT_RELATION_TYPES,
  CONTENT_STATUSES,
  elementMetadataSchema,
  LESSON_ELEMENT_TYPES,
  LESSON_STAGE_TYPES,
  ORIGIN_SOURCES,
  PEDAGOGICAL_FOCUSES,
  STAGE_DISPLAY_MODES,
  UNIT_ARCHETYPES,
} from '#/features/learning/logic/curriculum-model'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import type { Json } from '#/lib/supabase/database.types'
import { isMissingSchemaResource } from '#/lib/supabase/optional-schema'
import { requireAdmin } from './guard'

const unitSchema = z.string().min(2).max(16)
const idSchema = z.string().min(2).max(64)
const statusSchema = z.enum(CONTENT_STATUSES)

const sectionValues = z.object({
  title: z.string().trim().min(2).max(200),
  intro: z.string().trim().max(4000).nullable().default(null),
  position: z.number().int().min(0).max(1000).default(0),
  status: statusSchema.default('published'),
})

const lessonStageValues = z.object({
  sectionId: z.string().max(64).nullable().default(null),
  stageType: z.enum(LESSON_STAGE_TYPES).default('understand'),
  title: z.string().trim().min(2).max(200),
  goal: z.string().trim().max(1000).default(''),
  displayMode: z.enum(STAGE_DISPLAY_MODES).default('guided_cards'),
  position: z.number().int().min(0).max(1000).default(0),
  isEnabled: z.boolean().default(true),
  status: statusSchema.default('draft'),
})

const contentRelationValues = z.object({
  sourceType: z.enum([
    'lesson_block',
    'lesson_stage',
    'religious_text',
    'memorization_summary',
    'content_table',
    'distinction_table',
    'flashcard',
    'practice_item',
    'exam_question',
  ]),
  sourceId: idSchema,
  relationType: z.enum(CONTENT_RELATION_TYPES),
  targetType: z.enum([
    'lesson_block',
    'lesson_stage',
    'religious_text',
    'memorization_summary',
    'content_table',
    'distinction_table',
    'flashcard',
    'practice_item',
    'exam_question',
    'knowledge_node',
  ]),
  targetId: idSchema,
  note: z.string().trim().max(1000).nullable().default(null),
  position: z.number().int().min(0).max(10000).default(0),
})

const mindmapMetaSchema = z.object({
  unitId: unitSchema,
  title: z.string().trim().min(2).max(200),
  rootTitle: z.string().trim().min(2).max(200),
  mapType: z.string().trim().max(80).nullable().default(null),
  expectedUpdatedAt: z.string().nullable().optional(),
})

const mindmapNodeValues = z.object({
  parentId: z.string().trim().max(64).nullable().default(null),
  title: z.string().trim().min(1).max(400),
  summaryContent: z.string().trim().max(4000).nullable().default(null),
  memorizationId: z.string().trim().max(64).nullable().default(null),
  position: z.number().int().min(0).max(10000).default(0),
  status: statusSchema.default('published'),
})

const blockValues = z
  .object({
    kind: z.enum(['narrative', 'memorization', 'introduction', 'methodology']).default('narrative'),
    sectionId: z.string().max(64).nullable().default(null),
    stageId: z.string().max(64).nullable().optional(),
    title: z.string().trim().max(240).nullable().optional(),
    elementType: z.enum(LESSON_ELEMENT_TYPES).optional(),
    pedagogicalFocus: z.enum(PEDAGOGICAL_FOCUSES).optional(),
    metadata: elementMetadataSchema.optional(),
    originSource: z.enum(ORIGIN_SOURCES).optional(),
    originRef: z.string().trim().max(120).nullable().optional(),
    verbatimLocked: z.boolean().optional(),
    nodeIds: z.array(idSchema).max(40).optional(),
    body: z.string().trim().max(20000).default(''),
    position: z.number().int().min(0).max(100000).default(0),
    status: statusSchema.default('draft'),
  })
  .superRefine((values, context) => {
    const type = values.elementType ?? 'explanation'
    if (type === 'scriptural_evidence') {
      if (!values.metadata?.textId?.trim() && values.body.trim().length < 3) {
        context.addIssue({
          code: 'custom',
          path: ['metadata', 'textId'],
          message: 'اختر النص الشرعي الموثّق أو أدخل نص الدليل',
        })
      }
      return
    }
    if (type === 'comparison') {
      const hasGrid =
        (values.metadata?.headers?.length ?? 0) >= 2 && (values.metadata?.rows?.length ?? 0) >= 1
      if (!hasGrid && values.body.trim().length < 3) {
        context.addIssue({
          code: 'custom',
          path: ['metadata'],
          message: 'أدخل جدولي المقارنة أو وصف المقارنة',
        })
      }
      return
    }
    if (type === 'concept_definition') {
      const hasDef =
        Boolean(values.metadata?.technicalDefinition?.trim()) || values.body.trim().length >= 3
      if (!hasDef) {
        context.addIssue({
          code: 'custom',
          path: ['body'],
          message: 'أدخل التعريف الاصطلاحي للعنصر',
        })
      }
      return
    }
    if (type === 'recall_check') {
      if (!values.metadata?.prompt?.trim() && values.body.trim().length < 3) {
        context.addIssue({
          code: 'custom',
          path: ['metadata', 'prompt'],
          message: 'أدخل سؤال الاسترجاع النشط',
        })
      }
      return
    }
    if (values.body.trim().length < 3 && !values.metadata?.question?.trim()) {
      context.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'محتوى العنصر مطلوب (3 أحرف على الأقل)',
      })
    }
  })

const memorizationValues = z.object({
  title: z.string().trim().max(240).nullable().default(null),
  body: z.string().trim().min(3).max(20000),
  sectionId: z.string().max(64).nullable().default(null),
  isOfficialConceptual: z.boolean().default(true),
  showInLesson: z.boolean().default(true),
  showInMemorize: z.boolean().default(true),
  hiddenPhrases: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

const flashcardValues = z.object({
  front: z.string().trim().min(3).max(2000),
  back: z.string().trim().min(1).max(4000),
  cardType: z.string().trim().max(40).nullable().default(null),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

import {
  ALL_SELECTION_MODES,
  isInteractiveMode,
  isValidInteractivePair,
  practiceAnswerSpecSchema,
  practiceInteractionDataSchema,
} from '#/features/learning/logic/interactive-practice'

const choiceSchema = z.object({
  id: z.string().trim().min(1).max(16),
  body: z.string().trim().min(1).max(1000),
})

const practiceValues = z
  .object({
    kind: z.enum(['practice', 'comprehension', 'drill']).default('practice'),
    prompt: z.string().trim().min(3).max(4000),
    skill: z.string().trim().max(60).nullable().default(null),
    difficulty: z.number().int().min(1).max(5).default(2),
    position: z.number().int().min(0).max(100000).default(0),
    status: statusSchema.default('published'),
    selectionMode: z.enum(ALL_SELECTION_MODES).default('single'),
    choices: z.array(choiceSchema).max(6).default([]),
    correctChoiceIds: z.array(z.string().trim().min(1).max(16)).max(6).default([]),
    modelAnswer: z.string().trim().max(8000).default(''),
    interactionData: practiceInteractionDataSchema.nullable().default(null),
    answerSpec: practiceAnswerSpecSchema.nullable().default(null),
    selfCheckCriteria: z.array(z.string().trim().min(1).max(300)).max(12).default([]),
    explanation: z.string().trim().max(4000).default(''),
    primaryNodeId: z.string().trim().max(64).nullable().default(null),
    secondaryNodeIds: z.array(z.string().trim().max(64)).max(40).default([]),
    textId: z.string().trim().max(64).nullable().default(null),
    countsForMastery: z.boolean().default(true),
    source: z.string().trim().max(240).nullable().default(null),
  })
  .superRefine((values, context) => {
    if (new Set(values.choices.map((choice) => choice.id)).size !== values.choices.length) {
      context.addIssue({
        code: 'custom',
        path: ['choices'],
        message: 'معرّفات الخيارات يجب أن تكون فريدة',
      })
    }
    if (new Set(values.correctChoiceIds).size !== values.correctChoiceIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['correctChoiceIds'],
        message: 'لا تكرر الإجابة الصحيحة',
      })
    }
    if (values.status !== 'published') return
    if (values.selectionMode === 'open' || values.selectionMode === 'fill_blank') {
      if (!values.modelAnswer.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['modelAnswer'],
          message:
            values.selectionMode === 'fill_blank'
              ? 'الإجابة الصحيحة لإكمال الفراغ مطلوبة قبل النشر'
              : 'النموذج مطلوب قبل النشر',
        })
      }
      return
    }
    if (isInteractiveMode(values.selectionMode)) {
      if (
        !isValidInteractivePair(values.selectionMode, values.interactionData, values.answerSpec)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['interactionData'],
          message: 'أكمل بيانات التفاعل ومفتاح الإجابة المتطابق قبل النشر',
        })
      }
      return
    }
    if (values.choices.length < 2) {
      context.addIssue({ code: 'custom', path: ['choices'], message: 'أضف خيارين على الأقل' })
    }
    if (values.correctChoiceIds.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['correctChoiceIds'],
        message: 'حدّد الإجابة الصحيحة',
      })
    }
    if (
      (values.selectionMode === 'single' || values.selectionMode === 'true_false') &&
      values.correctChoiceIds.length !== 1
    ) {
      context.addIssue({
        code: 'custom',
        path: ['correctChoiceIds'],
        message: 'اختر إجابة صحيحة واحدة فقط',
      })
    }
    if (values.correctChoiceIds.some((id) => !values.choices.some((choice) => choice.id === id))) {
      context.addIssue({
        code: 'custom',
        path: ['correctChoiceIds'],
        message: 'كل الإجابات المحددة يجب أن تطابق خياراً موجوداً',
      })
    }
  })

const subQuestionSchema = z.object({
  nodeIds: z.array(idSchema).max(40).optional(),
  id: z.string().max(80).nullable().optional(),
  label: z.string().trim().max(4).nullable().default(null),
  prompt: z.string().trim().min(3).max(4000),
  commandVerb: z.string().trim().max(40).nullable().default(null),
  modelAnswer: z.string().trim().max(8000).default(''),
  criteria: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  position: z.number().int().min(0).max(100).default(0),
})

const examValues = z
  .object({
    kind: z.enum(['bac', 'suggested', 'extraction']).default('suggested'),
    year: z.number().int().min(1990).max(2100).nullable().default(null),
    topic: z.string().trim().max(120).nullable().default(null),
    passage: z.string().trim().max(8000).nullable().default(null),
    prompt: z.string().trim().min(3).max(8000),
    methodologyTip: z.string().trim().max(2000).nullable().default(null),
    textId: z.string().trim().max(64).nullable().default(null),
    source: z.string().trim().max(240).nullable().default(null),
    position: z.number().int().min(0).max(100000).default(0),
    status: statusSchema.default('draft'),
    subQuestions: z.array(subQuestionSchema).min(1).max(8),
  })
  .superRefine((values, context) => {
    if (values.status !== 'published') return
    for (const [index, sub] of values.subQuestions.entries()) {
      if (!sub.modelAnswer.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['subQuestions', index, 'modelAnswer'],
          message: 'الإجابة النموذجية مطلوبة لكل سؤال فرعي قبل النشر',
        })
      }
    }
  })

const textValues = z.object({
  kind: z.enum(['quran', 'hadith', 'athar', 'figh_text', 'historical_document']),
  body: z
    .string()
    .max(10000)
    .refine((value) => value.trim().length >= 3),
  reference: z.string().max(160).nullable().default(null),
  surah: z.string().max(80).nullable().default(null),
  ayah: z.string().max(20).nullable().default(null),
  sourceKind: z.string().trim().max(60).default(''),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

const stringMatrix = z.array(z.array(z.string().max(3000))).max(60)

const tableValues = z.object({
  title: z.string().trim().min(2).max(200),
  sectionId: z.string().max(64).nullable().default(null),
  tableType: z
    .enum([
      'structured_content',
      'comparison_matrix',
      'memory_summary',
      'memorization_summary',
      'evidence_bank',
    ])
    .default('structured_content'),
  header: z.array(z.string().max(500)).min(1).max(8),
  rows: stringMatrix,
  isComparison: z.boolean().default(false),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

const distinctionValues = z.object({
  title: z.string().trim().min(2).max(200),
  sectionId: z.string().max(64).nullable().default(null),
  columns: z.array(z.string().max(500)).min(1).max(8),
  rows: stringMatrix,
  goldenRule: z.string().trim().max(2000).nullable().default(null),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

const enrichmentValues = z.object({
  title: z.string().trim().min(2).max(300),
  body: z.string().trim().min(3).max(8000),
  position: z.number().int().min(0).max(100000).default(0),
  status: statusSchema.default('published'),
})

export const CONTENT_ENTITIES = CMS_ENTITIES
const entitySchema = z.enum(CMS_ENTITIES as unknown as [string, ...string[]])
const TABLE_MAP = CMS_TABLE_BY_ENTITY

const rpcIdResultSchema = z.object({
  id: z.string(),
  updated_at: z.string().nullable().optional(),
})

function newEntityId(unitId: string, prefix: string): string {
  return `${unitId}-${prefix}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 4)}`
}

function parseValues(entity: (typeof CONTENT_ENTITIES)[number], raw: unknown) {
  switch (entity) {
    case 'section':
      return sectionValues.parse(raw)
    case 'lesson_stage':
      return lessonStageValues.parse(raw)
    case 'content_relation':
      return contentRelationValues.parse(raw)
    case 'mindmap':
      return mindmapNodeValues.parse(raw)
    case 'lesson_block':
      return blockValues.parse(raw)
    case 'memorization':
      return memorizationValues.parse(raw)
    case 'flashcard':
      return flashcardValues.parse(raw)
    case 'practice':
      return practiceValues.parse(raw)
    case 'exam_question':
      return examValues.parse(raw)
    case 'religious_text':
      return textValues.parse(raw)
    case 'content_table':
      return tableValues.parse(raw)
    case 'distinction_table':
      return distinctionValues.parse(raw)
    case 'rule':
    case 'benefit':
      return enrichmentValues.parse(raw)
  }
}

export const unitPedagogySchema = z.object({
  unitId: unitSchema,
  unitArchetype: z.enum(UNIT_ARCHETYPES),
  scopeIn: z.array(z.string().max(400)).optional(),
  scopeOut: z.array(z.string().max(400)).optional(),
  crossUnitLinks: z.array(z.string().max(400)).optional(),
  performanceIndicators: z.array(z.string().max(400)).optional(),
  expectedUpdatedAt: z.string().nullable().optional(),
})

export const saveUnitPedagogyFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => unitPedagogySchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_update_unit_pedagogy', {
        p_unit_id: data.unitId,
        p_unit_archetype: data.unitArchetype,
        p_scope_in: (data.scopeIn ?? null) as unknown as Json | null,
        p_scope_out: (data.scopeOut ?? null) as unknown as Json | null,
        p_cross_unit_links: (data.crossUnitLinks ?? null) as unknown as Json | null,
        p_performance_indicators: (data.performanceIndicators ?? null) as unknown as Json | null,
        ...(data.expectedUpdatedAt !== undefined
          ? { p_expected_updated_at: data.expectedUpdatedAt }
          : {}),
      })
      if (error) throw toAppError(error)
      const parsed = z
        .object({ ok: z.literal(true), updated_at: z.string().optional() })
        .parse(result)
      return actionSuccess({ ok: true, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const reorderContentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        unitId: unitSchema,
        entity: z.enum(['section', 'lesson_stage', 'lesson_block', 'memorization', 'flashcard']),
        orderedIds: z.array(idSchema).min(1).max(300),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_reorder_entities', {
        p_unit_id: data.unitId,
        p_entity: data.entity,
        p_ordered_ids: data.orderedIds,
      })
      if (error) throw toAppError(error)
      return actionSuccess(
        z.object({ ok: z.literal(true), reorderedCount: z.number() }).parse(result),
      )
    } catch (error) {
      return actionFailure(error)
    }
  })

export const saveMindmapMetaFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => mindmapMetaSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_save_mindmap_meta', {
        p_unit_id: data.unitId,
        p_title: data.title,
        p_root_title: data.rootTitle,
        p_map_type: data.mapType,
        ...(data.expectedUpdatedAt !== undefined
          ? { p_expected_updated_at: data.expectedUpdatedAt }
          : {}),
      })
      if (error) throw toAppError(error)
      const parsed = rpcIdResultSchema.parse(result)
      return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

const saveSchema = z.object({
  entity: entitySchema,
  unitId: unitSchema,
  id: idSchema.nullable(),
  values: z.unknown(),
  expectedUpdatedAt: z.string().nullable().optional(),
})

export const saveContentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const entity = data.entity as (typeof CONTENT_ENTITIES)[number]
      const isNew = data.id === null
      const expectedUpdatedAt =
        !isNew && data.expectedUpdatedAt !== undefined ? data.expectedUpdatedAt : undefined

      if (entity === 'practice') {
        const values = practiceValues.parse(data.values)
        const practiceId = data.id ?? newEntityId(data.unitId, 'P')
        const { data: result, error } = await admin.supabase.rpc('cms_save_practice', {
          p_unit_id: data.unitId,
          p_id: practiceId,
          p_is_new: isNew,
          p_values: values as unknown as Json,
          ...(expectedUpdatedAt !== undefined ? { p_expected_updated_at: expectedUpdatedAt } : {}),
        })
        if (error) throw toAppError(error)
        const parsed = rpcIdResultSchema.parse(result)
        return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
      }

      if (entity === 'exam_question') {
        const values = examValues.parse(data.values)
        const questionId = data.id ?? newEntityId(data.unitId, 'X')
        const { data: result, error } = await admin.supabase.rpc('cms_save_exam', {
          p_unit_id: data.unitId,
          p_id: questionId,
          p_is_new: isNew,
          p_values: values as unknown as Json,
          ...(expectedUpdatedAt !== undefined ? { p_expected_updated_at: expectedUpdatedAt } : {}),
        })
        if (error) throw toAppError(error)
        const parsed = rpcIdResultSchema.parse(result)
        return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
      }

      const values = parseValues(entity, data.values)
      const id = data.id ?? newEntityId(data.unitId, entity === 'mindmap' ? 'MINDMAP-N' : entity)
      const { data: result, error } = await admin.supabase.rpc('cms_save_content', {
        p_entity: entity,
        p_unit_id: data.unitId,
        p_id: id,
        p_is_new: isNew,
        p_values: values as unknown as Json,
        ...(expectedUpdatedAt !== undefined ? { p_expected_updated_at: expectedUpdatedAt } : {}),
      })
      if (error) throw toAppError(error)
      const parsed = rpcIdResultSchema.parse(result)
      return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

const deleteSchema = z.object({ entity: entitySchema, id: idSchema })

export const deleteContentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('cms_delete_content', {
        p_entity: data.entity,
        p_id: data.id,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

const visibilitySchema = z.object({
  entity: entitySchema,
  id: idSchema,
  scope: z.enum(['default', 'lesson', 'memorize']).default('default'),
  visible: z.boolean(),
})

const visibilityResultSchema = z.object({
  ok: z.literal(true),
  id: z.string(),
  updated_at: z.string().nullable().optional(),
  status: z.string(),
  show_in_lesson: z.boolean().nullable().optional(),
  show_in_memorize: z.boolean().nullable().optional(),
})

export const setEntityVisibilityFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => visibilitySchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: result, error } = await admin.supabase.rpc('cms_set_item_visibility', {
        p_entity: data.entity,
        p_id: data.id,
        p_scope: data.scope,
        p_visible: data.visible,
      })
      if (error) throw toAppError(error)
      return actionSuccess(visibilityResultSchema.parse(result))
    } catch (error) {
      return actionFailure(error)
    }
  })

const restoreSchema = z.object({ revisionId: z.string().uuid() })

export const previewRevisionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => restoreSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const result = await admin.supabase
        .from('content_revisions')
        .select('entity_table, snapshot')
        .eq('id', data.revisionId)
        .single()
      if (result.error) throw toAppError(result.error)
      return actionSuccess({
        lines: formatRevisionPreview(result.data.entity_table, result.data.snapshot),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const restoreRevisionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => restoreSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('cms_restore_revision', {
        p_revision_id: data.revisionId,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listAdminUnitContentFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ unitId: unitSchema }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const supabase = admin.supabase

      const [
        unit,
        nodes,
        sections,
        blocks,
        memorization,
        flashcards,
        practice,
        questions,
        texts,
        tables,
        distinctions,
        rules,
        benefits,
        mindmap,
      ] = await Promise.all([
        supabase.from('units').select('*').eq('id', data.unitId).maybeSingle(),
        supabase
          .from('knowledge_nodes')
          .select('id,title')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('unit_sections')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('lesson_blocks')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('memorization_summaries')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('flashcards')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('practice_items')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('exam_questions')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('religious_texts')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('content_tables')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('distinction_tables')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('unit_rules')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('unit_benefits')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase.from('mindmaps').select('*').eq('unit_id', data.unitId).maybeSingle(),
      ])

      for (const result of [
        unit,
        nodes,
        sections,
        blocks,
        memorization,
        flashcards,
        practice,
        questions,
        texts,
        tables,
        distinctions,
        rules,
        benefits,
        mindmap,
      ]) {
        if (result.error) throw toAppError(result.error)
      }

      const practiceIds = (practice.data ?? []).map((item) => item.id)
      const questionIds = (questions.data ?? []).map((question) => question.id)

      const [
        choices,
        keys,
        subs,
        mindmapNodes,
        stagesResult,
        relationsResult,
        officialElementsResult,
      ] = await Promise.all([
        practiceIds.length
          ? supabase
              .from('practice_choices')
              .select('*')
              .in('practice_id', practiceIds)
              .order('position')
          : Promise.resolve({ data: [], error: null }),
        practiceIds.length
          ? supabase.from('practice_answer_keys').select('*').in('practice_id', practiceIds)
          : Promise.resolve({ data: [], error: null }),
        questionIds.length
          ? supabase
              .from('exam_sub_questions')
              .select('*')
              .in('question_id', questionIds)
              .eq('is_deleted', false)
              .order('position')
          : Promise.resolve({ data: [], error: null }),
        mindmap.data?.id
          ? supabase
              .from('mindmap_nodes')
              .select('*')
              .eq('mindmap_id', mindmap.data.id)
              .eq('is_deleted', false)
              .order('position')
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from('lesson_stages')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('content_relations')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
        supabase
          .from('official_elements')
          .select('id, title, position')
          .eq('unit_id', data.unitId)
          .order('position'),
      ])

      for (const result of [choices, keys, subs, mindmapNodes, officialElementsResult]) {
        if (result.error) throw toAppError(result.error)
      }

      if (stagesResult.error && !isMissingSchemaResource(stagesResult.error)) {
        throw toAppError(stagesResult.error)
      }
      if (relationsResult.error && !isMissingSchemaResource(relationsResult.error)) {
        throw toAppError(relationsResult.error)
      }

      const schemaExtended = !stagesResult.error && !relationsResult.error

      const subIds = (subs.data ?? []).map((sub) => sub.id)
      const answers = subIds.length
        ? await supabase.from('exam_model_answers').select('*').in('sub_question_id', subIds)
        : { data: [], error: null }

      if (answers.error) throw toAppError(answers.error)

      const revisions = await supabase
        .from('content_revisions')
        .select('id, unit_id, entity_table, entity_id, action, created_at')
        .eq('unit_id', data.unitId)
        .in('entity_table', [...Object.values(TABLE_MAP), 'mindmaps'])
        .order('created_at', { ascending: false })
        .limit(100)
      if (revisions.error) throw toAppError(revisions.error)

      return actionSuccess({
        schemaExtended,
        unit: unit.data,
        nodes: nodes.data ?? [],
        officialElements: officialElementsResult.data ?? [],
        sections: sections.data ?? [],
        lessonStages: stagesResult.data ?? [],
        blocks: blocks.data ?? [],
        contentRelations: relationsResult.data ?? [],
        memorization: memorization.data ?? [],
        flashcards: flashcards.data ?? [],
        practice: practice.data ?? [],
        choices: choices.data ?? [],
        answerKeys: keys.data ?? [],
        examQuestions: questions.data ?? [],
        examSubQuestions: subs.data ?? [],
        modelAnswers: answers.data ?? [],
        texts: texts.data ?? [],
        tables: tables.data ?? [],
        distinctionTables: distinctions.data ?? [],
        rules: rules.data ?? [],
        benefits: benefits.data ?? [],
        mindmap: mindmap.data ?? null,
        mindmapNodes: mindmapNodes.data ?? [],
        revisions: revisions.data ?? [],
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
