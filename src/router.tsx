import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { currentCspNonce } from '#/lib/security/nonce-context'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  // nonce من طلب الجاري (يُركَّب في src/server.ts) ليضعه Start على سكربتاته المضمّنة.
  const nonce = currentCspNonce()
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    ssr: nonce ? { nonce } : undefined,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
