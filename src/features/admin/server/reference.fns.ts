import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import type { Json } from '#/lib/supabase/database.types'
import { requireAdmin } from './guard'

/**
 * الطبقة المرجعية في نظام المحتوى: العُقد المعرفية والعناصر الرسمية وهدف التقسيم.
 * القراءة عبر RLS (سياسة admin_all)، والكتابة حصرًا عبر دوال SQL التي تتحقق من
 * المدير وتسجّل نسخة قابلة للاسترجاع (الهجرة 17).
 */

const unitSchema = z.string().min(2).max(16)
const idSchema = z.string().min(2).max(64)

/** نفس القائمتين اللتين تتحقق منهما private.cms_write_content_row. */
export const KNOWLEDGE_CLASSIFICATIONS = [
  'conceptual_element',
  'rule',
  'evidence',
  'term',
  'method',
  'objective',
] as const
export const APPROVAL_STATUSES = [
  'within_approved_scope',
  'needs_verification',
  'out_of_scope',
] as const
export const VERIFICATION_METHODS = ['exact', 'fuzzy', 'weak_fuzzy', 'manual'] as const

const knowledgeNodeValues = z.object({
  title: z.string().trim().min(2).max(240),
  classification: z.enum(KNOWLEDGE_CLASSIFICATIONS),
  approvalStatus: z.enum(APPROVAL_STATUSES),
  coreSummary: z.string().trim().max(4000).nullable().default(null),
  explanation: z.string().trim().max(12000).nullable().default(null),
  didacticExample: z.string().trim().max(8000).nullable().default(null),
  keywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  sectionId: z.string().trim().max(64).nullable().default(null),
  officialElementRefs: z.array(z.string().trim().min(1).max(64)).max(60).default([]),
  position: z.number().int().min(0).max(100000).default(0),
})

const officialElementValues = z.object({
  title: z.string().trim().min(2).max(240),
  position: z.number().int().min(0).max(100000).default(0),
  verification: z
    .object({
      page: z.number().int().min(1).max(500).nullable().default(null),
      method: z.enum(VERIFICATION_METHODS).nullable().default(null),
      note: z.string().trim().max(600).nullable().default(null),
    })
    .default({ page: null, method: null, note: null }),
})

const saveSchema = z.object({
  unitId: unitSchema,
  id: idSchema.nullable(),
  values: z.unknown(),
  expectedUpdatedAt: z.string().nullable().optional(),
})

const objectiveSchema = z.object({
  sectionId: idSchema,
  objective: z.string().trim().max(1200),
  expectedUpdatedAt: z.string().nullable().optional(),
})

function newRefId(unitId: string, prefix: string): string {
  return `${unitId}-${prefix}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 4)}`
}

function expectedUpdated(value: string | null | undefined): {
  p_expected_updated_at?: string | null
} {
  return value === undefined ? {} : { p_expected_updated_at: value }
}

/** قائمة العُقد والعناصر التقسيمات لواجهة التحرير. */
export const listReferenceLayerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ unitId: unitSchema }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const [nodes, elements, sections] = await Promise.all([
        admin.supabase
          .from('knowledge_nodes')
          .select(
            'id, title, classification, core_summary, explanation, didactic_example, keywords, approval_status, official_element_refs, section_id, position, is_deleted, updated_at',
          )
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position')
          .order('id'),
        admin.supabase
          .from('official_elements')
          .select('id, title, verification, position, updated_at')
          .eq('unit_id', data.unitId)
          .order('position')
          .order('id'),
        admin.supabase
          .from('unit_sections')
          .select('id, title, learning_objective, position, updated_at')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position'),
      ])
      for (const result of [nodes, elements, sections]) {
        if (result.error) throw toAppError(result.error)
      }
      return actionSuccess({
        nodes: nodes.data ?? [],
        elements: elements.data ?? [],
        sections: sections.data ?? [],
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const saveKnowledgeNodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const values = knowledgeNodeValues.parse(data.values)
      const id = data.id ?? newRefId(data.unitId, 'KN')
      const { data: result, error } = await admin.supabase.rpc('cms_save_knowledge_node', {
        p_unit_id: data.unitId,
        p_id: id,
        p_values: {
          title: values.title,
          classification: values.classification,
          approval_status: values.approvalStatus,
          core_summary: values.coreSummary,
          explanation: values.explanation,
          didactic_example: values.didacticExample,
          keywords: values.keywords,
          section_id: values.sectionId,
          official_element_refs: values.officialElementRefs,
          position: values.position,
        } as unknown as Json,
        ...expectedUpdated(data.id ? data.expectedUpdatedAt : undefined),
      })
      if (error) throw toAppError(error)
      const parsed = z
        .object({ id: z.string(), updated_at: z.string().nullable().optional() })
        .parse(result)
      return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const saveOfficialElementFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const values = officialElementValues.parse(data.values)
      const id = data.id ?? newRefId(data.unitId, 'CE')
      const { data: result, error } = await admin.supabase.rpc('cms_save_official_element', {
        p_unit_id: data.unitId,
        p_id: id,
        p_values: {
          title: values.title,
          position: values.position,
          verification: {
            page: values.verification.page,
            method: values.verification.method,
            ...(values.verification.note ? { note: values.verification.note } : {}),
          },
        } as unknown as Json,
        ...expectedUpdated(data.id ? data.expectedUpdatedAt : undefined),
      })
      if (error) throw toAppError(error)
      const parsed = z
        .object({ id: z.string(), updated_at: z.string().nullable().optional() })
        .parse(result)
      return actionSuccess({ id: parsed.id, updatedAt: parsed.updated_at ?? null })
    } catch (error) {
      return actionFailure(error)
    }
  })

const deleteSchema = z.object({ id: idSchema })

export const deleteKnowledgeNodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('cms_delete_content', {
        p_entity: 'knowledge_node',
        p_id: data.id,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const deleteOfficialElementFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('cms_delete_official_element', { p_id: data.id })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const setSectionObjectiveFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => objectiveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('cms_update_section_objective', {
        p_section_id: data.sectionId,
        p_learning_objective: data.objective,
        ...expectedUpdated(data.expectedUpdatedAt),
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

/** لوحة التغطية: أرقام المواد لكل تقسيم + الفجوات (الحكم يحسبه logic/coverage.ts). */
export const coverageBoardFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const { data, error } = await admin.supabase.rpc('admin_coverage_board')
    if (error) throw toAppError(error)
    return actionSuccess({ board: data ?? null })
  } catch (error) {
    return actionFailure(error)
  }
})
