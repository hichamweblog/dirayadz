import { z } from 'zod'
import { ALL_SELECTION_MODES } from '#/features/learning/logic/interactive-practice'

export const pageSize = 20
export const paging = z.object({
  page: z.number().int().min(1).max(100000).optional(),
  query: z.string().trim().max(120).optional(),
})
export const orderFilters = paging.extend({
  status: z
    .enum(['pending_review', 'awaiting_payment', 'approved', 'rejected', 'cancelled'])
    .optional(),
  method: z.enum(['baridimob', 'ccp', 'cod']).optional(),
})
export const studentsFilter = paging.extend({ account: z.enum(['active', 'suspended']).optional() })
export const passFilter = paging.pick({ page: true }).extend({
  season: z.string().uuid().optional(),
  state: z.enum(['active', 'expired', 'inactive']).optional(),
})
export const questionsFilter = paging.extend({
  unit: z.string().max(16).optional(),
  section: z.string().trim().max(64).optional(),
  concept: z.string().trim().max(64).optional(),
  bank: z.enum(['practice', 'exam']).optional(),
  year: z.number().int().min(1960).max(2100).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  source: z.string().trim().max(120).optional(),
  format: z.enum([...ALL_SELECTION_MODES, 'bac', 'suggested', 'extraction']).optional(),
})
export function bounds(page = 1): [number, number] {
  return [(page - 1) * pageSize, page * pageSize - 1]
}
