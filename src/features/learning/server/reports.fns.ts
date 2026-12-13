import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireUser } from '#/features/auth/server/session'
import { actionFailure, actionSuccess, toAppError } from '#/lib/errors'

const reportSchema = z.object({
  unitId: z.string().min(2).max(16).nullable(),
  tab: z.enum(['lesson', 'review', 'practice', 'exam']).nullable(),
  itemId: z.string().max(64).nullable(),
  kind: z.enum([
    'scientific',
    'quran_hadith',
    'linguistic',
    'question_answer',
    'technical',
    'suggestion',
  ]),
  message: z.string().trim().min(10).max(2000),
})

export const submitContentReportFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reportSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { error } = await context.supabase.from('content_reports').insert({
        user_id: context.userId,
        unit_id: data.unitId,
        tab: data.tab,
        item_id: data.itemId,
        kind: data.kind,
        message: data.message,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })
