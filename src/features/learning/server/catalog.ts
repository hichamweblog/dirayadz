import type { SupabaseServer } from '#/features/auth/server/session'
import { toAppError } from '#/lib/errors'
import { type Entry, latestBy, origin, writtenState } from '../logic/path'
import { collectAllPages } from '../logic/review-cards'
import { sectionLinks } from '../logic/section-links'
import { visibleStatuses } from './access'

async function pages<T>(
  query: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  return collectAllPages<T>(async (start, size) => {
    const { data, error } = await query(start, start + size - 1)
    if (error) throw toAppError(error)
    return data ?? []
  }, 500)
}

export async function catalog(
  db: SupabaseServer,
  user: string,
  season: string,
  units: string[],
  owner: boolean,
  sections: { id: string; unit_id: string }[],
): Promise<Entry[]> {
  if (!units.length) return []
  const statuses = visibleStatuses(owner)
  const [nodes, practice, questions, answers, written] = await Promise.all([
    pages((a, b) =>
      db
        .from('knowledge_nodes')
        .select('id,unit_id,section_id')
        .in('unit_id', units)
        .eq('is_deleted', false)
        .order('id')
        .range(a, b),
    ),
    pages((a, b) =>
      db
        .from('practice_items')
        .select('id,unit_id,prompt,selection_mode,status,source,primary_node_id')
        .in('unit_id', units)
        .in('status', statuses)
        .eq('is_deleted', false)
        .order('unit_id')
        .order('position')
        .order('id')
        .range(a, b),
    ),
    pages((a, b) =>
      db
        .from('exam_questions')
        .select('id,unit_id,prompt,kind,year,status,source')
        .in('unit_id', units)
        .in('status', statuses)
        .eq('is_deleted', false)
        .order('unit_id')
        .order('position')
        .order('id')
        .range(a, b),
    ),
    pages((a, b) =>
      db
        .from('practice_attempts')
        .select('practice_item_id,is_correct,self_assessment')
        .eq('user_id', user)
        .eq('season_id', season)
        .in('unit_id', units)
        .order('created_at', { ascending: false })
        .order('id')
        .range(a, b),
    ),
    pages((a, b) =>
      db
        .from('exam_attempts')
        .select('sub_question_id,model_answer_revealed_at,self_assessment')
        .eq('user_id', user)
        .eq('season_id', season)
        .in('unit_id', units)
        .order('attempted_at', { ascending: false })
        .order('id')
        .range(a, b),
    ),
  ])
  const parts = new Map<string, string[]>()
  const questionNodes = new Map<string, string[]>()
  const links = new Map(
    units.map((id) => [
      id,
      sectionLinks(
        id,
        nodes,
        sections.filter((s) => s.unit_id === id).map((s) => s.id),
      ),
    ]),
  )
  // Bound PostgREST URL length even for an owner preview of the entire curriculum.
  const batches = Array.from({ length: Math.ceil(questions.length / 60) }, (_, i) =>
    questions.slice(i * 60, i * 60 + 60).map((q) => q.id),
  )
  await Promise.all(
    batches.map(async (ids) => {
      const rows = await pages((a, b) =>
        db
          .from('exam_sub_questions')
          .select('id,question_id,node_ids')
          .in('question_id', ids)
          .eq('is_deleted', false)
          .order('id')
          .range(a, b),
      )
      for (const row of rows) {
        parts.set(row.question_id, [...(parts.get(row.question_id) ?? []), row.id])
        questionNodes.set(row.question_id, [
          ...(questionNodes.get(row.question_id) ?? []),
          ...(row.node_ids ?? []),
        ])
      }
    }),
  )
  const latest = latestBy(answers, (a) => a.practice_item_id)
  const attempts = latestBy(
    written.map((a) => ({
      id: a.sub_question_id,
      revealed: Boolean(a.model_answer_revealed_at),
      selfAssessment: a.self_assessment,
    })),
    (a) => a.id,
  )
  return [
    ...practice.map<Entry>((p) => {
      const answer = latest.get(p.id)
      return {
        id: p.id,
        sectionIds: links.get(p.unit_id)?.([p.primary_node_id]) ?? [],
        origin: origin(p.source),
        unitId: p.unit_id,
        tab: 'practice',
        format:
          p.selection_mode === 'multiple' || p.selection_mode === 'open'
            ? p.selection_mode
            : 'single',
        year: null,
        prompt: p.prompt,
        draft: p.status === 'draft',
        state: !answer
          ? 'new'
          : answer.is_correct === null
            ? answer.self_assessment === 'needs_review' || answer.self_assessment === 'incomplete'
              ? 'retry'
              : 'attempted'
            : answer.is_correct
              ? 'right'
              : 'wrong',
      }
    }),
    ...questions
      .filter((q) => parts.has(q.id))
      .map<Entry>((q) => ({
        id: q.id,
        sectionIds: links.get(q.unit_id)?.(questionNodes.get(q.id) ?? []) ?? [],
        origin: origin(q.source),
        unitId: q.unit_id,
        tab: 'exam',
        format: q.kind,
        year: q.year,
        prompt: q.prompt,
        draft: q.status === 'draft',
        state: writtenState(parts.get(q.id) ?? [], attempts),
      })),
  ]
}
