import { createServerFn } from '@tanstack/react-start'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { bounds, passFilter, questionsFilter } from '../logic/queues'
import { requireAdmin } from './guard'

export const listPassesFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => passFilter.parse(input))
  .handler(async ({ data }) => {
    try {
      const { supabase: db } = await requireAdmin()
      const now = new Date().toISOString()
      let query = db
        .from('subscriptions')
        .select('id,user_id,season_id,starts_at,ends_at,is_active,source', { count: 'exact' })
        .order('starts_at', { ascending: false })
        .order('id')
      if (data.season) query = query.eq('season_id', data.season)
      if (data.state === 'expired') query = query.lte('ends_at', now)
      else if (data.state) query = query.gt('ends_at', now).eq('is_active', data.state === 'active')
      const [passes, seasons] = await Promise.all([
        query.range(...bounds(data.page)),
        db.from('seasons').select('id,name_ar').order('ends_on', { ascending: false }).limit(50),
      ])
      if (passes.error) throw toAppError(passes.error)
      if (seasons.error) throw toAppError(seasons.error)
      const profiles = passes.data.length
        ? await db
            .from('profiles')
            .select('id,email')
            .in(
              'id',
              passes.data.map((p) => p.user_id),
            )
        : { data: [], error: null }
      if (profiles.error) throw toAppError(profiles.error)
      return actionSuccess({
        total: passes.count ?? 0,
        seasons: seasons.data,
        rows: passes.data.map((p) => ({
          id: p.id,
          email: profiles.data?.find((u) => u.id === p.user_id)?.email,
          season: seasons.data.find((s) => s.id === p.season_id)?.name_ar,
          source: p.source,
          start: p.starts_at,
          end: p.ends_at,
          state:
            Date.parse(p.ends_at) <= Date.parse(now)
              ? ('expired' as const)
              : p.is_active
                ? ('active' as const)
                : ('inactive' as const),
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listQuestionsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => questionsFilter.parse(input))
  .handler(async ({ data }) => {
    try {
      const { supabase: db } = await requireAdmin()
      const exam = data.bank === 'exam'
      const units = db
        .from('units')
        .select('id,title_ar')
        .eq('is_deleted', false)
        .order('position')
        .limit(100)
      const practice = db
        .from('practice_items')
        .select('id,unit_id,prompt,selection_mode,difficulty,source,status', { count: 'exact' })
      const written = db
        .from('exam_questions')
        .select('id,unit_id,prompt,kind,year,source,status', { count: 'exact' })
      if (exam && data.year) written.eq('year', data.year)
      if (data.difficulty) practice.eq('difficulty', data.difficulty)
      if (data.format === 'single' || data.format === 'multiple' || data.format === 'open')
        practice.eq('selection_mode', data.format)
      else if (data.format) written.eq('kind', data.format)
      for (const query of [practice, written]) {
        query
          .eq('is_deleted', false)
          .order('unit_id')
          .order('position')
          .order('id')
          .range(...bounds(data.page))
        if (data.status) query.eq('status', data.status)
        if (data.unit) query.eq('unit_id', data.unit)
        if (data.query) query.ilike('prompt', `%${data.query}%`)
        if (data.source) query.ilike('source', `%${data.source}%`)
      }
      const [catalog, result] = await Promise.all([units, exam ? written : practice])
      if (catalog.error) throw toAppError(catalog.error)
      if (result.error) throw toAppError(result.error)
      return actionSuccess({
        units: catalog.data,
        total: result.count ?? 0,
        rows: result.data.map((row) => ({
          id: row.id,
          unitId: row.unit_id,
          prompt: row.prompt,
          status: row.status,
          source: row.source,
          format: 'kind' in row ? row.kind : row.selection_mode,
          level: 'year' in row ? row.year : row.difficulty,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })
