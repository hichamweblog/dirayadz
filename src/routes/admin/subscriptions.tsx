import { createFileRoute } from '@tanstack/react-router'
import { SubscriptionDirectory } from '#/features/admin/components/SubscriptionDirectory'
import { passFilter } from '#/features/admin/logic/queues'
import { listPassesFn } from '#/features/admin/server/queues.fns'

export const Route = createFileRoute('/admin/subscriptions')({
  validateSearch: (search) => passFilter.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listPassesFn({ data: deps }),
  component: SubscriptionDirectory,
})
