import { createFileRoute } from '@tanstack/react-router'
import { AdminOrdersPage } from '#/features/admin/components/AdminOrdersPage'
import { orderFilters } from '#/features/admin/logic/queues'
import { listOrdersFn } from '#/features/admin/server/orders.fns'

export const Route = createFileRoute('/admin/orders')({
  validateSearch: (search) => orderFilters.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listOrdersFn({ data: deps }),
  component: AdminOrdersPage,
})
