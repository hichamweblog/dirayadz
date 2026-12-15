import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { sectionLinks } from '../logic/section-links'
import { assertAccessible, loadUnitAccess, visibleStatuses } from './access'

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
        blocks,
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
      ] = await Promise.all([
        context.supabase
          .from('unit_sections')
          .select('id, title, intro, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('lesson_blocks')
          .select('id, section_id, kind, body, emphasis, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .in('kind', ['narrative', 'introduction', 'methodology'])
          .order('position', { ascending: true }),
        context.supabase
          .from('memorization_summaries')
          .select('id, body, emphasis, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('content_tables')
          .select('id, section_id, table_type, title, header, rows, is_comparison_matrix, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('distinction_tables')
          .select('id, section_id, title, columns, rows, golden_rule, position')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .in('status', statuses)
          .order('position', { ascending: true }),
        context.supabase
          .from('religious_texts')
          .select('id, kind, body, reference, surah, ayah')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('unit_rules')
          .select('id, title, body')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
          .order('position', { ascending: true }),
        context.supabase
          .from('unit_benefits')
          .select('id, title, body')
          .eq('unit_id', data.unitId)
          .eq('is_deleted', false)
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
      ])

      for (const result of [
        sections,
        blocks,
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

      const linked = sectionLinks(
        data.unitId,
        nodes.data ?? [],
        sections.data?.map((s) => s.id) ?? [],
      )
      return actionSuccess({
        accessible: true as const,
        scope: `${context.userId}:${seasonId}:${data.unitId}`,
        unitTitle: access.unit.title_ar,
        officialUnitNumbers: access.unit.official_unit_numbers ?? [],
        unit: {
          id: access.unit.id,
          title: access.unit.title_ar,
          subtitle: access.unit.subtitle_ar,
          objective: access.unit.learning_objective,
          appNumber: access.unit.app_number,
          officialUnitNumbers: access.unit.official_unit_numbers ?? [],
          isFree: access.unit.is_free,
        },
        sections: (sections.data ?? []).map<LessonSection>((row) => ({
          practiceId: checks.data?.find((p) => linked([p.primary_node_id]).includes(row.id))?.id,
          id: row.id,
          title: row.title,
          intro: row.intro,
        })),
        blocks: (blocks.data ?? []).map<LessonBlock>((row) => ({
          id: row.id,
          sectionId: row.section_id,
          kind: row.kind,
          body: row.body,
          emphasis: asEmphasis(row.emphasis),
        })),
        memorization: (memorization.data ?? []).map((row) => ({
          id: row.id,
          body: row.body,
          emphasis: asEmphasis(row.emphasis),
        })),
        tables: (tables.data ?? []).map<ContentTable>((row) => ({
          id: row.id,
          sectionId: row.section_id,
          tableType: row.table_type,
          title: row.title,
          header: asStringArray(row.header),
          rows: asRows(row.rows),
          isComparison: row.is_comparison_matrix,
        })),
        distinctionTables: (distinctionTables.data ?? []).map<DistinctionTable>((row) => ({
          id: row.id,
          sectionId: row.section_id,
          title: row.title,
          columns: asStringArray(row.columns),
          rows: asRecordRows(row.rows),
          goldenRule: row.golden_rule,
        })),
        texts: (texts.data ?? []).map<ReligiousText>((row) => ({
          id: row.id,
          kind: row.kind,
          body: row.body,
          reference: row.reference,
          surah: row.surah,
          ayah: row.ayah,
        })),
        rules: (rules.data ?? []).map<EnrichmentItem>((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
        })),
        benefits: (benefits.data ?? []).map<EnrichmentItem>((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
        })),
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
