import { createFileRoute } from '@tanstack/react-router'
import { EditorialBank } from '#/features/admin/components/EditorialBank'
import { questionsFilter } from '#/features/admin/logic/queues'
import { listQuestionsFn } from '#/features/admin/server/queues.fns'

export const Route = createFileRoute('/admin/questions')({
  validateSearch: (search) => questionsFilter.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listQuestionsFn({ data: deps }),
  component: EditorialBank,
})
