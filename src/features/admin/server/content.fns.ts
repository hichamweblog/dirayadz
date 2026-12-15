import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { CMS_ENTITIES, CMS_TABLE_BY_ENTITY } from '#/features/admin/logic/cms'
import type { SupabaseServer } from '#/features/auth/server/session'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { requireAdmin } from './guard'

const unitSchema = z.string().min(2).max(16)
const idSchema = z.string().min(2).max(64)

const sectionValues = z.object({
  title: z.string().trim().min(2).max(200),
  intro: z.string().trim().max(4000).nullable().default(null),
  position: z.number().int().min(0).max(1000).default(0),
})

const mindmapMetaSchema = z.object({
  unitId: unitSchema,
  title: z.string().trim().min(2).max(200),
  rootTitle: z.string().trim().min(2).max(200),
  mapType: z.string().trim().max(80).nullable().default(null),
})

const mindmapNodeValues = z.object({
  parentId: z.string().trim().max(64).nullable().default(null),
  title: z.string().trim().min(1).max(400),
  position: z.number().int().min(0).max(10000).default(0),
})

const blockValues = z.object({
  kind: z.enum(['narrative', 'memorization', 'introduction', 'methodology']).default('narrative'),
  sectionId: z.string().max(64).nullable().default(null),
  body: z.string().trim().min(3).max(20000),
  position: z.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
})

const memorizationValues = z.object({
  body: z.string().trim().min(3).max(20000),
  sectionId: z.string().max(64).nullable().default(null),
  position: z.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
})

const flashcardValues = z.object({
  front: z.string().trim().min(3).max(2000),
  back: z.string().trim().min(1).max(4000),
  cardType: z.string().trim().max(40).nullable().default(null),
  position: z.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
})

const choiceSchema = z.object({
  id: z.string().trim().min(1).max(4),
  body: z.string().trim().min(1).max(1000),
})

const practiceValues = z
  .object({
    kind: z.enum(['practice', 'comprehension', 'drill']).default('practice'),
    prompt: z.string().trim().min(3).max(4000),
    skill: z.string().trim().max(60).nullable().default(null),
    difficulty: z.number().int().min(1).max(5).default(2),
    position: z.number().int().min(0).max(100000).default(0),
    status: z.enum(['draft', 'published', 'archived']).default('published'),
    selectionMode: z.enum(['single', 'multiple', 'open']).default('single'),
    choices: z.array(choiceSchema).max(6).default([]),
    correctChoiceIds: z.array(z.string().trim().min(1).max(4)).max(6).default([]),
    modelAnswer: z.string().trim().max(8000).default(''),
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
    if (values.selectionMode === 'open') {
      if (!values.modelAnswer.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['modelAnswer'],
          message: 'النموذج مطلوب قبل النشر',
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
    if (values.selectionMode === 'single' && values.correctChoiceIds.length !== 1) {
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
    status: z.enum(['draft', 'published', 'archived']).default('draft'),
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
  status: z.enum(['draft', 'published', 'archived']).default('published'),
})

const distinctionValues = z.object({
  title: z.string().trim().min(2).max(200),
  sectionId: z.string().max(64).nullable().default(null),
  columns: z.array(z.string().max(500)).min(1).max(8),
  rows: stringMatrix,
  goldenRule: z.string().trim().max(2000).nullable().default(null),
  position: z.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
})

const enrichmentValues = z.object({
  title: z.string().trim().min(2).max(300),
  body: z.string().trim().min(3).max(8000),
  position: z.number().int().min(0).max(100000).default(0),
})

export const CONTENT_ENTITIES = CMS_ENTITIES
const entitySchema = z.enum(CMS_ENTITIES as unknown as [string, ...string[]])

type AdminSupabase = SupabaseServer

type DynamicWriter = {
  upsert: (values: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>
  update: (values: Record<string, unknown>) => {
    eq: (column: string, value: string) => PromiseLike<{ error: { message: string } | null }>
  }
}

function writer(supabase: AdminSupabase, table: string) {
  return supabase.from(table) as unknown as DynamicWriter
}

const TABLE_MAP = CMS_TABLE_BY_ENTITY

async function saveRevision(
  supabase: AdminSupabase,
  actorId: string,
  table: string,
  entityId: string,
  action: 'create' | 'update' | 'delete' | 'restore',
  snapshot: unknown,
  unitId: string,
) {
  const { error } = await supabase.from('content_revisions').insert({
    unit_id: unitId,
    entity_table: table,
    entity_id: entityId,
    action,
    snapshot: snapshot as never,
    created_by: actorId,
  })
  if (error) throw toAppError(error)

  const audit = await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: `content.${action}`,
    entity_table: table,
    entity_id: entityId,
    metadata: { revision_action: action },
  })
  if (audit.error) throw toAppError(audit.error)
}

async function ensureUnitMindmap(
  supabase: AdminSupabase,
  unitId: string,
): Promise<{ id: string; title: string; root_title: string }> {
  const { data: existing, error } = await supabase
    .from('mindmaps')
    .select('id, title, root_title')
    .eq('unit_id', unitId)
    .maybeSingle()

  if (error) throw toAppError(error)
  if (existing) return existing

  const { data: unit } = await supabase
    .from('units')
    .select('title_ar')
    .eq('id', unitId)
    .maybeSingle()

  const mapId = `${unitId}-MINDMAP`
  const title = unit?.title_ar ? `خريطة ${unit.title_ar}` : `خريطة ${unitId}`
  const rootTitle = unit?.title_ar ?? unitId

  const { error: insertError } = await supabase.from('mindmaps').upsert({
    id: mapId,
    unit_id: unitId,
    title,
    root_title: rootTitle,
    is_deleted: false,
  })
  if (insertError) throw toAppError(insertError)
  return { id: mapId, title, root_title: rootTitle }
}

async function validateConcepts(db: SupabaseServer, unitId: string, ids: string[]) {
  if (!ids.length) return
  const { data, error } = await db
    .from('knowledge_nodes')
    .select('id')
    .eq('unit_id', unitId)
    .eq('is_deleted', false)
  if (error) throw toAppError(error)
  const active = new Set(data.map((n) => n.id))
  if (ids.some((id) => !active.has(id)))
    throw new AppError('VALIDATION_FAILED', 'راجع ارتباط السؤال بمفاهيم هذه الوحدة.')
}

async function syncExamSubQuestions(
  supabase: AdminSupabase,
  questionId: string,
  subQuestions: z.infer<typeof subQuestionSchema>[],
) {
  const { data: existingSubs, error: existingError } = await supabase
    .from('exam_sub_questions')
    .select('id, is_deleted')
    .eq('question_id', questionId)
    .order('position', { ascending: true })
  if (existingError) throw toAppError(existingError)

  const allExistingIds = new Set((existingSubs ?? []).map((sub) => sub.id))
  const activeExistingIds = new Set(
    (existingSubs ?? []).filter((sub) => !sub.is_deleted).map((sub) => sub.id),
  )
  const keptIds = new Set<string>()
  let seq = (existingSubs ?? []).length

  for (const [index, sub] of subQuestions.entries()) {
    let subId = sub.id && allExistingIds.has(sub.id) ? sub.id : ''
    if (!subId) {
      do {
        seq += 1
        subId = `${questionId}-S${String(seq).padStart(2, '0')}`
      } while (allExistingIds.has(subId) || keptIds.has(subId))
    }
    keptIds.add(subId)
    // The parsed values are also used for the revision snapshot.
    sub.id = subId

    const { error: subError } = await supabase.from('exam_sub_questions').upsert({
      id: subId,
      question_id: questionId,
      label: sub.label,
      prompt: sub.prompt,
      command_verb: sub.commandVerb,
      ...(sub.nodeIds ? { node_ids: sub.nodeIds } : {}),
      position: index,
      is_deleted: false,
    })
    if (subError) throw toAppError(subError)

    if (sub.modelAnswer.trim()) {
      const { error: answerError } = await supabase.from('exam_model_answers').upsert({
        sub_question_id: subId,
        model_answer: sub.modelAnswer,
        self_check_criteria: sub.criteria,
      })
      if (answerError) throw toAppError(answerError)
    } else {
      const { error: delAnsError } = await supabase
        .from('exam_model_answers')
        .delete()
        .eq('sub_question_id', subId)
      if (delAnsError) throw toAppError(delAnsError)
    }
  }

  const removedIds = [...activeExistingIds].filter((id) => !keptIds.has(id))
  if (removedIds.length) {
    const { error: staleError } = await supabase
      .from('exam_sub_questions')
      .update({ is_deleted: true })
      .in('id', removedIds)
    if (staleError) throw toAppError(staleError)
  }
}

function parseValues(entity: (typeof CONTENT_ENTITIES)[number], raw: unknown) {
  switch (entity) {
    case 'section':
      return sectionValues.parse(raw)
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

export const saveMindmapMetaFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => mindmapMetaSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const mapId = `${data.unitId}-MINDMAP`
      const row = {
        id: mapId,
        unit_id: data.unitId,
        title: data.title,
        root_title: data.rootTitle,
        map_type: data.mapType,
        is_deleted: false,
      }
      const { error } = await admin.supabase.from('mindmaps').upsert(row)
      if (error) throw toAppError(error)

      await saveRevision(
        admin.supabase,
        admin.userId,
        'mindmaps',
        mapId,
        'update',
        row,
        data.unitId,
      )
      return actionSuccess({ id: mapId })
    } catch (error) {
      return actionFailure(error)
    }
  })

const saveSchema = z.object({
  entity: entitySchema,
  unitId: unitSchema,
  id: idSchema.nullable(),
  values: z.unknown(),
})

export const saveContentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const entity = data.entity as (typeof CONTENT_ENTITIES)[number]
      const table = TABLE_MAP[entity]

      if (entity === 'practice') {
        const values = practiceValues.parse(data.values)
        if (values.primaryNodeId)
          await validateConcepts(admin.supabase, data.unitId, [values.primaryNodeId])
        const practiceId = data.id ?? `${data.unitId}-P-${Date.now().toString(36)}`
        const { error } = await admin.supabase.from('practice_items').upsert({
          id: practiceId,
          unit_id: data.unitId,
          kind: values.kind,
          prompt: values.prompt,
          skill: values.skill,
          difficulty: values.difficulty,
          selection_mode: values.selectionMode,
          primary_node_id: values.primaryNodeId,
          secondary_node_ids: values.secondaryNodeIds,
          text_id: values.textId,
          counts_for_mastery: values.countsForMastery,
          source: values.source,
          position: values.position,
          status: values.status,
          is_deleted: false,
        })
        if (error) throw toAppError(error)

        const { error: deleteChoicesError } = await admin.supabase
          .from('practice_choices')
          .delete()
          .eq('practice_id', practiceId)
        if (deleteChoicesError) throw toAppError(deleteChoicesError)

        const choiceRows = values.selectionMode === 'open' ? [] : values.choices
        if (choiceRows.length > 0) {
          const { error: choicesError } = await admin.supabase.from('practice_choices').insert(
            choiceRows.map((choice, index) => ({
              practice_id: practiceId,
              choice_id: choice.id,
              body: choice.body,
              position: index,
            })),
          )
          if (choicesError) throw toAppError(choicesError)
        }

        const hasAnswerKey =
          values.selectionMode === 'open'
            ? Boolean(values.modelAnswer.trim())
            : values.correctChoiceIds.length > 0 &&
              values.correctChoiceIds.every((id) => choiceRows.some((choice) => choice.id === id))

        if (hasAnswerKey) {
          const { error: keyError } = await admin.supabase.from('practice_answer_keys').upsert({
            practice_id: practiceId,
            correct_choice_ids: values.selectionMode === 'open' ? [] : values.correctChoiceIds,
            model_answer: values.modelAnswer.trim() || null,
            self_check_criteria: values.selfCheckCriteria,
            explanation: values.explanation,
          })
          if (keyError) throw toAppError(keyError)
        } else {
          const { error: keyError } = await admin.supabase
            .from('practice_answer_keys')
            .delete()
            .eq('practice_id', practiceId)
          if (keyError) throw toAppError(keyError)
        }

        await saveRevision(
          admin.supabase,
          admin.userId,
          table,
          practiceId,
          data.id ? 'update' : 'create',
          { ...values, id: practiceId },
          data.unitId,
        )
        return actionSuccess({ id: practiceId })
      }

      if (entity === 'exam_question') {
        const values = examValues.parse(data.values)
        await validateConcepts(
          admin.supabase,
          data.unitId,
          values.subQuestions.flatMap((s) => s.nodeIds ?? []),
        )
        const questionId = data.id ?? `${data.unitId}-X-${Date.now().toString(36)}`

        const { error } = await admin.supabase.from('exam_questions').upsert({
          id: questionId,
          unit_id: data.unitId,
          kind: values.kind,
          year: values.year,
          topic: values.topic,
          passage: values.passage,
          prompt: values.prompt,
          methodology_tip: values.methodologyTip,
          text_id: values.textId,
          source: values.source,
          position: values.position,
          status: values.status,
          is_deleted: false,
        })
        if (error) throw toAppError(error)

        await syncExamSubQuestions(admin.supabase, questionId, values.subQuestions)

        await saveRevision(
          admin.supabase,
          admin.userId,
          table,
          questionId,
          data.id ? 'update' : 'create',
          { ...values, id: questionId },
          data.unitId,
        )
        return actionSuccess({ id: questionId })
      }

      if (entity === 'mindmap') {
        const values = mindmapNodeValues.parse(data.values)
        const mindmap = await ensureUnitMindmap(admin.supabase, data.unitId)
        const nodeId = data.id ?? `${mindmap.id}-N-${Date.now().toString(36)}`
        const row = {
          id: nodeId,
          mindmap_id: mindmap.id,
          parent_id: values.parentId === nodeId ? null : values.parentId,
          title: values.title,
          position: values.position,
          is_deleted: false,
        }
        const { error } = await admin.supabase.from('mindmap_nodes').upsert(row)
        if (error) throw toAppError(error)

        await saveRevision(
          admin.supabase,
          admin.userId,
          'mindmap_nodes',
          nodeId,
          data.id ? 'update' : 'create',
          row,
          data.unitId,
        )
        return actionSuccess({ id: nodeId })
      }

      const values = parseValues(entity, data.values) as Record<string, unknown>
      const id = data.id ?? `${data.unitId}-${entity}-${Date.now().toString(36)}`

      const row: Record<string, unknown> = { id, unit_id: data.unitId, is_deleted: false }
      if (entity === 'section') {
        Object.assign(row, {
          title: values.title,
          intro: values.intro,
          position: values.position,
        })
      } else if (entity === 'lesson_block') {
        Object.assign(row, {
          kind: values.kind,
          section_id: values.sectionId,
          body: values.body,
          position: values.position,
          status: values.status,
        })
      } else if (entity === 'memorization') {
        Object.assign(row, {
          body: values.body,
          section_id: values.sectionId,
          position: values.position,
          status: values.status,
        })
      } else if (entity === 'flashcard') {
        Object.assign(row, {
          front: values.front,
          back: values.back,
          card_type: values.cardType,
          position: values.position,
          status: values.status,
        })
      } else if (entity === 'religious_text') {
        Object.assign(row, {
          kind: values.kind,
          body: values.body,
          reference: values.reference,
          surah: values.surah,
          ayah: values.ayah,
          source_kind: values.sourceKind || values.kind,
          position: values.position,
        })
      } else if (entity === 'content_table') {
        Object.assign(row, {
          title: values.title,
          section_id: values.sectionId ?? null,
          table_type: values.tableType ?? 'structured_content',
          header: values.header,
          rows: values.rows,
          is_comparison_matrix: values.isComparison,
          position: values.position,
          status: values.status,
        })
      } else if (entity === 'distinction_table') {
        const rows = (values.rows as string[][]).map((cells) => {
          const record: Record<string, string> = {}
          cells.forEach((cell, index) => {
            record[`col_${index + 1}`] = cell
          })
          return record
        })
        Object.assign(row, {
          title: values.title,
          section_id: values.sectionId ?? null,
          columns: values.columns,
          rows,
          golden_rule: values.goldenRule,
          position: values.position,
          status: values.status,
        })
      } else {
        Object.assign(row, {
          title: values.title,
          body: values.body,
          position: values.position,
        })
      }

      const { error } = await writer(admin.supabase, table).upsert(row)
      if (error) throw toAppError(error)

      await saveRevision(
        admin.supabase,
        admin.userId,
        table,
        id,
        data.id ? 'update' : 'create',
        row,
        data.unitId,
      )
      return actionSuccess({ id })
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
      const entity = data.entity as (typeof CONTENT_ENTITIES)[number]
      const table = TABLE_MAP[entity]

      const { data: existing, error: readError } = await admin.supabase
        .from(table)
        .select('*')
        .eq('id', data.id)
        .maybeSingle()
      if (readError) throw toAppError(readError)
      if (!existing) throw new AppError('VALIDATION_FAILED', 'العنصر غير موجود')

      const existingRow = existing as unknown as Record<string, unknown>
      let unitId = typeof existingRow.unit_id === 'string' ? existingRow.unit_id : null
      if (!unitId && table === 'mindmap_nodes' && typeof existingRow.mindmap_id === 'string') {
        const { data: mapRow } = await admin.supabase
          .from('mindmaps')
          .select('unit_id')
          .eq('id', existingRow.mindmap_id)
          .maybeSingle()
        unitId = mapRow?.unit_id ?? null
      }
      if (!unitId) {
        throw new AppError('VALIDATION_FAILED', 'تعذر تحديد الوحدة المرتبطة بهذا المحتوى')
      }

      const { error } = await writer(admin.supabase, table)
        .update({ is_deleted: true })
        .eq('id', data.id)
      if (error) throw toAppError(error)
      await saveRevision(admin.supabase, admin.userId, table, data.id, 'delete', existing, unitId)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

const restoreSchema = z.object({ revisionId: z.string().uuid() })

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export const previewRevisionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => restoreSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const result = await admin.supabase
        .from('content_revisions')
        .select('snapshot')
        .eq('id', data.revisionId)
        .single()
      if (result.error) throw toAppError(result.error)
      const snapshot = asRecord(result.data.snapshot)
      const fields = [
        'title',
        'intro',
        'body',
        'front',
        'back',
        'passage',
        'prompt',
        'explanation',
        'modelAnswer',
      ]
      const lines = fields.flatMap((key) => {
        const value = snapshot?.[key]
        return typeof value === 'string' && value ? [value] : []
      })
      return actionSuccess({ lines })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const restoreRevisionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => restoreSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { data: revision, error } = await admin.supabase
        .from('content_revisions')
        .select('unit_id, entity_table, entity_id, snapshot')
        .eq('id', data.revisionId)
        .maybeSingle()
      if (error) throw toAppError(error)
      if (!revision) throw new AppError('VALIDATION_FAILED', 'النسخة غير موجودة')
      if (
        !(Object.values(TABLE_MAP) as string[]).includes(revision.entity_table) &&
        revision.entity_table !== 'mindmaps'
      ) {
        throw new AppError('VALIDATION_FAILED', 'نوع المحتوى غير صالح للاستعادة')
      }

      const table = revision.entity_table
      const snapshot = asRecord(revision.snapshot)
      if (!snapshot || snapshot.id !== revision.entity_id) {
        throw new AppError('VALIDATION_FAILED', 'بيانات النسخة غير صالحة')
      }
      if (typeof snapshot.unit_id === 'string' && snapshot.unit_id !== revision.unit_id) {
        throw new AppError('VALIDATION_FAILED', 'الوحدة المرتبطة بالنسخة غير متطابقة')
      }

      if (table === 'practice_items' && 'selectionMode' in snapshot) {
        const values = practiceValues.parse(snapshot)
        const practiceRow = {
          id: revision.entity_id,
          unit_id: revision.unit_id,
          kind: values.kind,
          prompt: values.prompt,
          skill: values.skill,
          difficulty: values.difficulty,
          selection_mode: values.selectionMode,
          primary_node_id: values.primaryNodeId,
          secondary_node_ids: values.secondaryNodeIds,
          text_id: values.textId,
          counts_for_mastery: values.countsForMastery,
          source: values.source,
          position: values.position,
          status: values.status,
          is_deleted: false,
        }
        const { error: itemError } = await admin.supabase.from('practice_items').upsert(practiceRow)
        if (itemError) throw toAppError(itemError)

        const { error: deleteChoicesError } = await admin.supabase
          .from('practice_choices')
          .delete()
          .eq('practice_id', revision.entity_id)
        if (deleteChoicesError) throw toAppError(deleteChoicesError)

        const choiceRows =
          values.selectionMode === 'open'
            ? []
            : values.choices.map((choice, position) => ({
                practice_id: revision.entity_id,
                choice_id: choice.id,
                body: choice.body,
                position,
              }))
        if (choiceRows.length) {
          const { error: choicesError } = await admin.supabase
            .from('practice_choices')
            .insert(choiceRows)
          if (choicesError) throw toAppError(choicesError)
        }

        const hasAnswerKey =
          values.selectionMode === 'open'
            ? Boolean(values.modelAnswer.trim())
            : values.correctChoiceIds.length > 0 &&
              values.correctChoiceIds.every((id) =>
                values.choices.some((choice) => choice.id === id),
              )
        if (hasAnswerKey) {
          const { error: keyError } = await admin.supabase.from('practice_answer_keys').upsert({
            practice_id: revision.entity_id,
            correct_choice_ids: values.selectionMode === 'open' ? [] : values.correctChoiceIds,
            model_answer: values.modelAnswer.trim() || null,
            self_check_criteria: values.selfCheckCriteria,
            explanation: values.explanation,
          })
          if (keyError) throw toAppError(keyError)
        } else {
          const { error: keyError } = await admin.supabase
            .from('practice_answer_keys')
            .delete()
            .eq('practice_id', revision.entity_id)
          if (keyError) throw toAppError(keyError)
        }
      } else if (table === 'exam_questions' && Array.isArray(snapshot.subQuestions)) {
        const values = examValues.parse(snapshot)
        const questionId = revision.entity_id
        const questionRow = {
          id: questionId,
          unit_id: revision.unit_id,
          kind: values.kind,
          year: values.year,
          topic: values.topic,
          passage: values.passage,
          prompt: values.prompt,
          methodology_tip: values.methodologyTip,
          text_id: values.textId,
          source: values.source,
          position: values.position,
          status: values.status,
          is_deleted: false,
        }
        const { error: questionError } = await admin.supabase
          .from('exam_questions')
          .upsert(questionRow)
        if (questionError) throw toAppError(questionError)

        await syncExamSubQuestions(admin.supabase, questionId, values.subQuestions)
        snapshot.subQuestions = values.subQuestions
      } else {
        const { error: restoreError } = await writer(admin.supabase, table).upsert({
          ...snapshot,
          is_deleted: false,
        })
        if (restoreError) throw toAppError(restoreError)
      }

      await saveRevision(
        admin.supabase,
        admin.userId,
        table,
        revision.entity_id,
        'restore',
        snapshot,
        revision.unit_id,
      )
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

      const [choices, keys, subs, mindmapNodes] = await Promise.all([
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
      ])

      for (const result of [choices, keys, subs, mindmapNodes]) {
        if (result.error) throw toAppError(result.error)
      }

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
        unit: unit.data,
        nodes: nodes.data ?? [],
        sections: sections.data ?? [],
        blocks: blocks.data ?? [],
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
