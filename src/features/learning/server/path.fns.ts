import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { latestBy, nextStep, writtenState } from '../logic/path'
import { isLessonComplete } from '../logic/pillar-progress'
import { loadUnitAccess, visibleStatuses } from './access'
import { loadUnitHeaderSummary } from './pillar'

export const getPathFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ unitId: z.string().min(2).max(16) }).parse(input))
  .handler(async ({ data: { unitId } }) => {
    try {
      const { supabase: db, userId } = await requireUser()
      const { unit, accessible, season, isOwner } = await loadUnitAccess(db, userId, unitId)
      const base = { unitId, unitTitle: unit.title_ar }
      if (!accessible || !season) return actionSuccess({ ...base, accessible: false as const })
      const statuses = visibleStatuses(isOwner)
      const sections = await db
        .from('unit_sections')
        .select('id,title,unit_id')
        .eq('unit_id', unitId)
        .eq('is_deleted', false)
        .in('status', statuses)
        .order('position')
      if (sections.error) throw toAppError(sections.error)
      const [
        done,
        progress,
        cards,
        visibleCards,
        nodes,
        practiceItems,
        examQuestions,
        practiceAttempts,
        examAttempts,
      ] = await Promise.all([
        db
          .from('user_section_progress')
          .select('section_id')
          .eq('unit_id', unitId)
          .eq('user_id', userId)
          .eq('season_id', season.id),
        db
          .from('user_unit_progress')
          .select('last_tab,last_item_id,reading_completed_at')
          .eq('unit_id', unitId)
          .eq('user_id', userId)
          .eq('season_id', season.id)
          .maybeSingle(),
        db
          .from('user_card_states')
          .select('card_id')
          .eq('unit_id', unitId)
          .eq('user_id', userId)
          .eq('season_id', season.id)
          .lte('due_at', new Date().toISOString()),
        db
          .from('flashcards')
          .select('id')
          .eq('unit_id', unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        db
          .from('knowledge_nodes')
          .select('id,section_id')
          .eq('unit_id', unitId)
          .eq('is_deleted', false),
        db
          .from('practice_items')
          .select('id,status,primary_node_id,secondary_node_ids')
          .eq('unit_id', unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        db
          .from('exam_questions')
          .select('id,status')
          .eq('unit_id', unitId)
          .eq('is_deleted', false)
          .in('status', statuses),
        db
          .from('practice_attempts')
          .select('practice_item_id,is_correct')
          .eq('unit_id', unitId)
          .eq('user_id', userId)
          .eq('season_id', season.id)
          .order('created_at', { ascending: false }),
        db
          .from('exam_attempts')
          .select('sub_question_id,model_answer_revealed_at,self_assessment')
          .eq('unit_id', unitId)
          .eq('user_id', userId)
          .eq('season_id', season.id)
          .order('attempted_at', { ascending: false }),
      ])
      for (const result of [
        done,
        progress,
        cards,
        visibleCards,
        nodes,
        practiceItems,
        examQuestions,
        practiceAttempts,
        examAttempts,
      ]) {
        if (result.error) throw toAppError(result.error)
      }

      const questionIds = (examQuestions.data ?? []).map((q) => q.id)
      const subQuestions = questionIds.length
        ? await db
            .from('exam_sub_questions')
            .select('id,question_id,node_ids')
            .in('question_id', questionIds)
            .eq('is_deleted', false)
        : { data: [], error: null }
      if (subQuestions.error) throw toAppError(subQuestions.error)

      const nodeSection = new Map((nodes.data ?? []).map((n) => [n.id, n.section_id]))
      const latestPractice = latestBy(practiceAttempts.data ?? [], (a) => a.practice_item_id)
      const latestExam = latestBy(examAttempts.data ?? [], (a) => a.sub_question_id)

      const practiceEntries = (practiceItems.data ?? []).map((p) => {
        const nodeIds = [p.primary_node_id, ...(p.secondary_node_ids ?? [])].filter(
          (id): id is string => Boolean(id),
        )
        const sectionIds = [
          ...new Set(
            nodeIds
              .map((nodeId) => nodeSection.get(nodeId))
              .filter((sid): sid is string => Boolean(sid)),
          ),
        ]
        const attempt = latestPractice.get(p.id)
        const state = !attempt
          ? ('new' as const)
          : attempt.is_correct === null
            ? ('attempted' as const)
            : attempt.is_correct
              ? ('right' as const)
              : ('wrong' as const)
        return {
          sectionIds,
          tab: 'practice' as const,
          state,
          draft: p.status !== 'published',
        }
      })

      const subsByQuestion = new Map<string, Array<{ id: string; node_ids: string[] | null }>>()
      for (const sq of subQuestions.data ?? []) {
        const list = subsByQuestion.get(sq.question_id) ?? []
        list.push(sq)
        subsByQuestion.set(sq.question_id, list)
      }

      const examEntries = (examQuestions.data ?? []).map((q) => {
        const subs = subsByQuestion.get(q.id) ?? []
        const sectionIds = [
          ...new Set(
            subs
              .flatMap((sq) => sq.node_ids ?? [])
              .map((nodeId) => nodeSection.get(nodeId))
              .filter((sid): sid is string => Boolean(sid)),
          ),
        ]
        const state = writtenState(
          subs.map((sq) => sq.id),
          new Map(
            [...latestExam.entries()].map(([k, v]) => [
              k,
              {
                revealed: Boolean(v.model_answer_revealed_at),
                selfAssessment: v.self_assessment,
              },
            ]),
          ),
        )
        return {
          sectionIds,
          tab: 'exam' as const,
          state,
          draft: q.status !== 'published',
        }
      })

      const allEntries = [...practiceEntries, ...examEntries]
      const completed = new Set(done.data?.map((s) => s.section_id))
      const topics = sections.data.map((s) => {
        const hasPractice = practiceEntries.some((e) => e.sectionIds.includes(s.id))
        const hasExam = examEntries.some((e) => e.sectionIds.includes(s.id))
        const checkTab = hasPractice ? ('practice' as const) : hasExam ? ('exam' as const) : null
        return {
          ...s,
          done: completed.has(s.id),
          check: checkTab ? { tab: checkTab, section: s.id } : null,
        }
      })

      const pendingPractice = practiceEntries.filter(
        (e) => e.state === 'new' || e.state === 'wrong',
      )
      const pendingExam = examEntries.filter(
        (e) =>
          e.state === 'new' ||
          e.state === 'partial' ||
          e.state === 'retry' ||
          e.state === 'attempted',
      )

      const last = progress.data
      const resumeTab =
        last?.last_tab === 'practice' && pendingPractice.length > 0
          ? ('practice' as const)
          : last?.last_tab === 'exam' && pendingExam.length > 0
            ? ('exam' as const)
            : null
      const activeCards = new Set(visibleCards.data?.map((c) => c.id))
      const due = cards.data?.filter((c) => activeCards.has(c.card_id)).length ?? 0
      const readingDone = isLessonComplete({
        sectionsTotal: topics.length,
        sectionsCompleted: topics.filter((topic) => topic.done).length,
        readingDone: Boolean(last?.reading_completed_at),
      })
      const next = nextStep({
        resume: resumeTab,
        due,
        readingDone,
        practiceLeft: pendingPractice.length,
        writingLeft: pendingExam.length,
      })
      const nextTopic =
        topics.find((t) => !t.done && t.id === last?.last_item_id) ?? topics.find((t) => !t.done)

      const headerSummary = await loadUnitHeaderSummary({
        supabase: db,
        userId,
        seasonId: season.id,
        unitId,
        isOwner,
        statuses,
      })

      return actionSuccess({
        ...base,
        accessible: true as const,
        officialUnitNumbers: unit.official_unit_numbers ?? [],
        pillarProgress: headerSummary.pillarProgress,
        nextUnit: headerSummary.nextUnit,
        path: {
          unitId,
          objective: unit.learning_objective,
          topics,
          due,
          next,
          item:
            next === 'lesson' && (last || nextTopic)
              ? (nextTopic?.id ?? 'book-synthesis')
              : undefined,
          resume: Boolean(resumeTab),
          practiceTotal: isOwner ? practiceEntries.length : null,
          attempted: practiceEntries.filter((e) => e.state !== 'new').length,
          wrong: practiceEntries.filter((e) => e.state === 'wrong').length,
          writingTotal: isOwner ? examEntries.length : null,
          written: examEntries.filter((e) => e.state !== 'new' && e.state !== 'partial').length,
          review: examEntries.filter((e) => e.state === 'retry').length,
          preview: isOwner,
          published:
            isOwner && unit.status === 'published' ? allEntries.filter((e) => !e.draft).length : 0,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
