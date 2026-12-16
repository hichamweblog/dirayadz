import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { assertStudentPayloadSafe } from '#/features/admin/logic/authoring-validation'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { isMissingSchemaResource } from '#/lib/supabase/optional-schema'
import { recommendUnitArchetype } from '../logic/curriculum-model'
import {
  buildStructuredLesson,
  type RawElementBlockRow,
  type RawRelationRow,
  type RawStageRow,
} from '../logic/legacy-adapter'
import { sectionLinks } from '../logic/section-links'
import { assertAccessible, loadUnitAccess, visibleStatuses } from './access'
import { loadUnitHeaderSummary } from './pillar'

const unitInputSchema = z.object({ unitId: z.string().min(2).max(16) })

export type Emphasis = { text: string; role?: string }

export type LessonSection = { id: string; title: string; intro: string | null; practiceId?: string }
export type LessonBlock = {
  id: string
  sectionId: string | null
  kind: 'narrative' | 'memorization' | 'introduction' | 'methodology'
  body: string
  emphasis: Emphasis[]
}
export type ContentTable = {
  id: string
  sectionId: string | null
  tableType: string
  title: string
  header: string[]
  rows: string[][]
  isComparison: boolean
}
export type DistinctionTable = {
  id: string
  sectionId: string | null
  title: string
  columns: string[]
  rows: Record<string, string>[]
  goldenRule: string | null
}
export type ReligiousText = {
  id: string
  kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
  body: string
  reference: string | null
  surah: string | null
  ayah: string | null
}
export type EnrichmentItem = { id: string; title: string; body: string }

function asEmphasis(value: unknown): Emphasis[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (typeof entry === 'string') return [{ text: entry }]
    if (entry && typeof entry === 'object' && 'text' in entry) {
      const text = (entry as { text: unknown }).text
      if (typeof text !== 'string') return []
      const role = (entry as { role?: unknown }).role
      return [{ text, ...(typeof role === 'string' ? { role } : {}) }]
    }
    return []
  })
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function asRows(value: unknown): string[][] {
  if (!Array.isArray(value)) return []
  return value.map((row) => (Array.isArray(row) ? asStringArray(row) : []))
}

function asRecordRows(value: unknown): Record<string, string>[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row) => {
    if (Array.isArray(row)) {
      const record: Record<string, string> = {}
      row.forEach((cell, index) => {
        record[`col_${index + 1}`] = typeof cell === 'string' ? cell : String(cell ?? '')
      })
      return [record]
    }
    if (!row || typeof row !== 'object') return []
    const record: Record<string, string> = {}
    for (const [key, cell] of Object.entries(row)) {
      record[key] = typeof cell === 'string' ? cell : String(cell ?? '')
    }
    return [record]
  })
}

function asRecordObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

export const getUnitLessonFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => unitInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const access = await loadUnitAccess(context.supabase, context.userId, data.unitId)

      if (!access.accessible) {
        return actionSuccess({
          accessible: false as const,
          reason: access.reason,
          unitTitle: access.unit.title_ar,
          officialUnitNumbers: access.unit.official_unit_numbers ?? [],
          unit: {
            id: access.unit.id,
            title: access.unit.title_ar,
            subtitle: access.unit.subtitle_ar,
            isFree: access.unit.is_free,
            appNumber: access.unit.app_number,
          },
          season: access.season,
        })
      }

      assertAccessible(access)

      const statuses = visibleStatuses(access.isOwner)
      const seasonId = access.season?.id ?? '00000000-0000-0000-0000-000000000000'
      const [
        sections,
        blocksExtended,
        memorization,
        tables,
        distinctionTables,
        texts,
        rules,
        benefits,
        progress,
        sectionProgress,
        nodes,
        checks,
        stagesResult,
        relationsResult,
        unitMetaExtended,
        unitVideoExtended,
      ] = await Promise.all([
        context.supabase
          .from('unit_sections')
          .select('id, title, intro, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('lesson_blocks')
          .select(
            'id, unit_id, section_id, stage_id, kind, title, element_type, pedagogical_focus, metadata, origin_source, origin_ref, verbatim_locked, node_ids, body, emphasis, position, status',
          )
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('memorization_summaries')
          .select('id, section_id, body, emphasis, node_ids, position, status, show_in_lesson')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('content_tables')
          .select(
            'id, section_id, table_type, title, header, rows, node_ids, is_comparison_matrix, position, status',
          )
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('distinction_tables')
          .select('id, section_id, title, columns, rows, node_ids, golden_rule, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('religious_texts')
          .select('id, kind, body, reference, surah, ayah, primary_node_id, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('unit_rules')
          .select('id, title, body, keywords, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('unit_benefits')
          .select('id, title, body, keywords, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('user_unit_progress')
          .select('reading_completed_at, last_item_id, last_tab, last_seen_at')
          .eq('user_id', context.userId)
          .eq('unit_id', data.unitId)
          .eq('season_id', seasonId)
          .maybeSingle(),
        context.supabase
          .from('user_section_progress')
          .select('section_id')
          .eq('user_id', context.userId)
          .eq('unit_id', data.unitId)
          .eq('season_id', seasonId),
        context.supabase
          .from('knowledge_nodes')
          .select('id,section_id,unit_id')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false),
        context.supabase
          .from('practice_items')
          .select('id,primary_node_id')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .not('primary_node_id', 'is', null)
          .order('position'),
        context.supabase
          .from('lesson_stages')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('content_relations')
          .select('*')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase.from('units').select('unit_archetype').eq('id', data.unitId).maybeSingle(),
        context.supabase.from('units').select('video_url').eq('id', data.unitId).maybeSingle(),
      ])

      for (const result of [
        sections,
        memorization,
        tables,
        distinctionTables,
        texts,
        rules,
        benefits,
        progress,
        sectionProgress,
        nodes,
        checks,
      ]) {
        if (result.error) throw toAppError(result.error)
      }

      if (stagesResult.error && !isMissingSchemaResource(stagesResult.error)) {
        throw toAppError(stagesResult.error)
      }
      if (relationsResult.error && !isMissingSchemaResource(relationsResult.error)) {
        throw toAppError(relationsResult.error)
      }
      if (unitMetaExtended.error && !isMissingSchemaResource(unitMetaExtended.error)) {
        throw toAppError(unitMetaExtended.error)
      }
      if (unitVideoExtended.error && !isMissingSchemaResource(unitVideoExtended.error)) {
        throw toAppError(unitVideoExtended.error)
      }

      let rawBlocksData: Array<Record<string, unknown>> = []
      if (blocksExtended.error) {
        if (!isMissingSchemaResource(blocksExtended.error)) {
          throw toAppError(blocksExtended.error)
        }
        const fallbackBlocks = await context.supabase
          .from('lesson_blocks')
          .select('id, unit_id, section_id, kind, body, emphasis, node_ids, position, status')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .in('kind', ['narrative', 'introduction', 'methodology'])
          .order('position', { ascending: true })
        if (fallbackBlocks.error) throw toAppError(fallbackBlocks.error)
        rawBlocksData = (fallbackBlocks.data ?? []) as Array<Record<string, unknown>>
      } else {
        rawBlocksData = (blocksExtended.data ?? []) as Array<Record<string, unknown>>
      }

      const hiddenSectionIds = new Set(
        (sections.data ?? [])
          .filter((row) => !statuses.includes(row.status as (typeof statuses)[number]))
          .map((row) => row.id),
      )
      const visibleSectionRows = (sections.data ?? []).filter(
        (row) => !hiddenSectionIds.has(row.id),
      )
      const isVisibleInSection = (sectionId: string | null) =>
        !sectionId || !hiddenSectionIds.has(sectionId)

      rawBlocksData = rawBlocksData.filter(
        (row) => typeof row.section_id !== 'string' || !hiddenSectionIds.has(row.section_id),
      )

      const linked = sectionLinks(
        data.unitId,
        nodes.data ?? [],
        visibleSectionRows.map((s) => s.id),
      )

      const mappedSections: LessonSection[] = visibleSectionRows.map((row) => ({
        practiceId: checks.data?.find((p) => linked([p.primary_node_id]).includes(row.id))?.id,
        id: row.id,
        title: row.title,
        intro: row.intro,
      }))

      const visibleMemorizationRows = (memorization.data ?? []).filter(
        (row) => row.show_in_lesson !== false,
      )

      const mappedTables: ContentTable[] = (tables.data ?? [])
        .filter((row) => isVisibleInSection(row.section_id))
        .map((row) => ({
          id: row.id,
          sectionId: row.section_id,
          tableType: row.table_type,
          title: row.title,
          header: asStringArray(row.header),
          rows: asRows(row.rows),
          isComparison: row.is_comparison_matrix,
        }))

      const mappedDistinctions: DistinctionTable[] = (distinctionTables.data ?? [])
        .filter((row) => isVisibleInSection(row.section_id))
        .map((row) => ({
          id: row.id,
          sectionId: row.section_id,
          title: row.title,
          columns: asStringArray(row.columns),
          rows: asRecordRows(row.rows),
          goldenRule: row.golden_rule,
        }))

      const mappedTexts: ReligiousText[] = (texts.data ?? []).map((row) => ({
        id: row.id,
        kind: row.kind,
        body: row.body,
        reference: row.reference,
        surah: row.surah,
        ayah: row.ayah,
      }))

      const mappedRules: EnrichmentItem[] = (rules.data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
      }))

      const mappedBenefits: EnrichmentItem[] = (benefits.data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
      }))

      const archetype =
        typeof unitMetaExtended.data?.unit_archetype === 'string'
          ? unitMetaExtended.data.unit_archetype
          : recommendUnitArchetype(data.unitId)

      const rawStages: RawStageRow[] = (stagesResult.data ?? []).map((row) => ({
        id: row.id,
        unitId: row.unit_id,
        sectionId: row.section_id,
        stageType: row.stage_type,
        title: row.title,
        goal: row.goal,
        displayMode: row.display_mode,
        position: row.position,
        isEnabled: row.is_enabled,
        status: row.status,
      }))

      const rawElements: RawElementBlockRow[] = rawBlocksData.map((row) => ({
        id: String(row.id),
        unitId: String(row.unit_id ?? data.unitId),
        sectionId: typeof row.section_id === 'string' ? row.section_id : null,
        stageId: typeof row.stage_id === 'string' ? row.stage_id : null,
        kind: (row.kind as LessonBlock['kind']) ?? 'narrative',
        title: typeof row.title === 'string' ? row.title : null,
        elementType: typeof row.element_type === 'string' ? row.element_type : 'explanation',
        pedagogicalFocus:
          typeof row.pedagogical_focus === 'string' ? row.pedagogical_focus : 'understand',
        metadata: asRecordObject(row.metadata),
        originSource: typeof row.origin_source === 'string' ? row.origin_source : 'json_sot',
        originRef: typeof row.origin_ref === 'string' ? row.origin_ref : null,
        verbatimLocked: Boolean(row.verbatim_locked),
        body: String(row.body ?? ''),
        emphasis: asEmphasis(row.emphasis),
        nodeIds: asStringArray(row.node_ids),
        position: typeof row.position === 'number' ? row.position : 0,
        status: typeof row.status === 'string' ? row.status : 'published',
      }))

      const rawRelations: RawRelationRow[] = (relationsResult.data ?? []).map((row) => ({
        id: row.id,
        unitId: row.unit_id,
        sourceType: row.source_type,
        sourceId: row.source_id,
        relationType: row.relation_type,
        targetType: row.target_type,
        targetId: row.target_id,
        note: row.note,
      }))

      const structuredLesson = buildStructuredLesson({
        unit: {
          id: access.unit.id,
          titleAr: access.unit.title_ar,
          learningObjective: access.unit.learning_objective,
          archetype,
          status: access.unit.status,
        },
        sections: mappedSections,
        stages: rawStages,
        blocks: rawElements,
        relations: rawRelations,
        memorization: visibleMemorizationRows.map((m) => ({
          id: m.id,
          sectionId: m.section_id,
          body: m.body,
          nodeIds: asStringArray(m.node_ids),
          position: m.position,
          status: m.status,
        })),
        tables: (tables.data ?? [])
          .filter((t) => isVisibleInSection(t.section_id))
          .map((t) => ({
            id: t.id,
            sectionId: t.section_id,
            title: t.title,
            header: asStringArray(t.header),
            rows: asRows(t.rows),
            nodeIds: asStringArray(t.node_ids),
            position: t.position,
            status: t.status,
          })),
        distinctionTables: (distinctionTables.data ?? [])
          .filter((d) => isVisibleInSection(d.section_id))
          .map((d) => ({
            id: d.id,
            sectionId: d.section_id,
            title: d.title,
            columns: asStringArray(d.columns),
            rows: asRows(d.rows),
            goldenRule: d.golden_rule,
            nodeIds: asStringArray(d.node_ids),
            position: d.position,
            status: d.status,
          })),
        texts: (texts.data ?? []).map((t) => ({
          id: t.id,
          kind: t.kind,
          body: t.body,
          reference: t.reference,
          surah: t.surah,
          ayah: t.ayah,
          primaryNodeId: t.primary_node_id,
          position: t.position,
        })),
        rules: (rules.data ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          keywords: asStringArray(r.keywords),
          position: r.position,
        })),
        benefits: (benefits.data ?? []).map((b) => ({
          id: b.id,
          title: b.title,
          body: b.body,
          keywords: asStringArray(b.keywords),
          position: b.position,
        })),
        includeUnpublished: access.isOwner,
      })

      if (!access.isOwner) {
        assertStudentPayloadSafe(structuredLesson.stages)
        assertStudentPayloadSafe(structuredLesson.stages.flatMap((s) => s.elements))
      }

      const headerSummary = await loadUnitHeaderSummary({
        supabase: context.supabase,
        userId: context.userId,
        seasonId,
        unitId: data.unitId,
        isOwner: access.isOwner,
        statuses,
      })

      return actionSuccess({
        accessible: true as const,
        scope: `${context.userId}:${seasonId}:${data.unitId}`,
        unitTitle: access.unit.title_ar,
        officialUnitNumbers: access.unit.official_unit_numbers ?? [],
        pillarProgress: headerSummary.pillarProgress,
        nextUnit: headerSummary.nextUnit,
        unit: {
          id: access.unit.id,
          title: access.unit.title_ar,
          subtitle: access.unit.subtitle_ar,
          objective: access.unit.learning_objective,
          appNumber: access.unit.app_number,
          officialUnitNumbers: access.unit.official_unit_numbers ?? [],
          isFree: access.unit.is_free,
          archetype,
          videoUrl:
            typeof unitVideoExtended.data?.video_url === 'string' &&
            unitVideoExtended.data.video_url.trim()
              ? unitVideoExtended.data.video_url.trim()
              : null,
        },
        sections: mappedSections,
        blocks: rawBlocksData
          .filter((row) => ['narrative', 'introduction', 'methodology'].includes(String(row.kind)))
          .map<LessonBlock>((row) => ({
            id: String(row.id),
            sectionId: typeof row.section_id === 'string' ? row.section_id : null,
            kind: (row.kind as LessonBlock['kind']) ?? 'narrative',
            body: String(row.body ?? ''),
            emphasis: asEmphasis(row.emphasis),
          })),
        memorization: visibleMemorizationRows.map((row) => ({
          id: row.id,
          body: row.body,
          emphasis: asEmphasis(row.emphasis),
        })),
        tables: mappedTables,
        distinctionTables: mappedDistinctions,
        texts: mappedTexts,
        rules: mappedRules,
        benefits: mappedBenefits,
        structuredLesson,
        progress: {
          readingCompletedAt: progress.data?.reading_completed_at ?? null,
          lastItemId: progress.data?.last_tab === 'lesson' ? progress.data.last_item_id : null,
          lastSeenAt: progress.data?.last_seen_at ?? null,
          completedSectionIds: (sectionProgress.data ?? []).map((row) => row.section_id),
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
