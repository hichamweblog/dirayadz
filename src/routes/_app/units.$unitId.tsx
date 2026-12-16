import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { UnitScreen } from '#/features/learning/components/UnitScreen'
import { getUnitLessonFn } from '#/features/learning/server/lesson.fns'
import { getPathFn } from '#/features/learning/server/path.fns'
import { getUnitReviewFn } from '#/features/learning/server/review.fns'
import { getSessionShellFn } from '#/features/learning/server/session.fns'

const searchSchema = z.object({
  tab: z.enum(['overview', 'lesson', 'review', 'practice', 'exam']).default('overview'),
  item: z.string().max(64).optional(),
  section: z.string().max(64).optional(),
})
export const Route = createFileRoute('/_app/units/$unitId')({
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: async ({ params: { unitId }, deps: { tab } }) => {
    const args = { data: { unitId } }
    switch (tab) {
      case 'overview':
        return { tab, result: await getPathFn(args) } as const
      case 'lesson':
        return { tab, result: await getUnitLessonFn(args) } as const
      case 'review':
        return { tab, result: await getUnitReviewFn(args) } as const
      case 'practice':
        return {
          tab,
          result: await getSessionShellFn({ data: { unitId, mode: 'practice' } }),
        } as const
      case 'exam':
        return { tab, result: await getSessionShellFn({ data: { unitId, mode: 'exam' } }) } as const
    }
  },
  component: UnitPage,
})
function UnitPage() {
  const { unitId } = Route.useParams()
  const { tab, item } = Route.useSearch()
  return <UnitScreen key={`${unitId}:${tab}:${item ?? ''}`} />
}
