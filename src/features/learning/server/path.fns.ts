import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { nextStep } from '../logic/path'
import {
  getActiveSeason,
  getSubscription,
  isOwnerAccount,
  loadUnitAccess,
  visibleStatuses,
} from './access'
import { catalog } from './catalog'

export const getBankFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const { supabase: db, userId } = await requireUser()
    const season = await getActiveSeason(db)
    const [owner, pass] = await Promise.all([
      isOwnerAccount(db, userId),
      getSubscription(db, userId, season.id),
    ])
    const { data, error } = await db
      .from('units')
      .select('id,title_ar,is_free,status')
      .eq('is_deleted', false)
      .in('status', visibleStatuses(owner))
      .order('position')
    if (error) throw toAppError(error)
    const units = (data ?? []).filter((u) => owner || u.is_free || pass?.isActive)
    const sections = units.length
      ? await db
          .from('unit_sections')
          .select('id,unit_id,title')
          .in(
            'unit_id',
            units.map((u) => u.id),
          )
          .eq('is_deleted', false)
          .order('position')
      : { data: [], error: null }
    if (sections.error) throw toAppError(sections.error)
    const entries = await catalog(
      db,
      userId,
      season.id,
      units.map((u) => u.id),
      owner,
      sections.data ?? [],
    )
    const published = new Set(units.filter((u) => u.status === 'published').map((u) => u.id))
    return actionSuccess({
      units,
      owner,
      sections: sections.data ?? [],
      entries: entries.map((e) => ({ ...e, draft: e.draft || !published.has(e.unitId) })),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const getPathFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ unitId: z.string().min(2).max(16) }).parse(input))
  .handler(async ({ data: { unitId } }) => {
    try {
      const { supabase: db, userId } = await requireUser()
      const { unit, accessible, season, isOwner } = await loadUnitAccess(db, userId, unitId)
      const base = { unitId, unitTitle: unit.title_ar }
      if (!accessible || !season) return actionSuccess({ ...base, accessible: false as const })
      const sections = await db
        .from('unit_sections')
        .select('id,title,unit_id')
        .eq('unit_id', unitId)
        .eq('is_deleted', false)
        .order('position')
      if (sections.error) throw toAppError(sections.error)
      const [done, progress, cards, visibleCards, entries] = await Promise.all([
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
          .in('status', visibleStatuses(isOwner)),
        catalog(db, userId, season.id, [unitId], isOwner, sections.data),
      ])
      for (const result of [done, progress, cards, visibleCards])
        if (result.error) throw toAppError(result.error)
      const completed = new Set(done.data?.map((s) => s.section_id))
      const topics = sections.data.map((s) => {
        const linked = entries.filter((e) => e.sectionIds.includes(s.id))
        const check =
          linked.find((e) => e.state === 'wrong' || e.state === 'retry') ??
          linked.find((e) => e.state === 'new') ??
          linked[0]
        return {
          ...s,
          done: completed.has(s.id),
          check: check ? { tab: check.tab, item: check.id } : null,
        }
      })
      const practice = entries.filter((e) => e.tab === 'practice'),
        writing = entries.filter((e) => e.tab === 'exam')
      const pending = entries.filter(
        (e) =>
          e.state === 'new' ||
          e.state === 'partial' ||
          e.state === 'wrong' ||
          e.state === 'retry' ||
          (e.tab === 'exam' && e.state === 'attempted'),
      )
      const last = progress.data
      const resume = pending.find((e) => e.tab === last?.last_tab && e.id === last.last_item_id)
      const activeCards = new Set(visibleCards.data?.map((c) => c.id))
      const due = cards.data?.filter((c) => activeCards.has(c.card_id)).length ?? 0
      const readingDone = Boolean(last?.reading_completed_at) && topics.every((s) => s.done)
      const next = nextStep({
        resume: resume?.tab ?? null,
        due,
        readingDone,
        practiceLeft: pending.filter((e) => e.tab === 'practice').length,
        writingLeft: pending.filter((e) => e.tab === 'exam').length,
      })
      const target =
        resume ??
        pending.find((e) => e.tab === next && e.state !== 'new') ??
        pending.find((e) => e.tab === next)
      const nextTopic =
        topics.find((t) => !t.done && t.id === last?.last_item_id) ?? topics.find((t) => !t.done)
      return actionSuccess({
        ...base,
        accessible: true as const,
        officialUnitNumbers: unit.official_unit_numbers ?? [],
        path: {
          unitId,
          objective: unit.learning_objective,
          topics,
          due,
          next,
          item:
            target?.id ??
            (next === 'lesson' && last ? (nextTopic?.id ?? 'book-synthesis') : undefined),
          resume: Boolean(resume),
          practice: practice.length,
          attempted: practice.filter((e) => e.state !== 'new').length,
          wrong: practice.filter((e) => e.state === 'wrong').length,
          writing: writing.length,
          written: writing.filter((e) => e.state !== 'new' && e.state !== 'partial').length,
          review: writing.filter((e) => e.state === 'retry').length,
          preview: isOwner,
          published: unit.status === 'published' ? entries.filter((e) => !e.draft).length : 0,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
