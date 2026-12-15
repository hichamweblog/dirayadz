import { createFileRoute, redirect } from '@tanstack/react-router'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { LandingPage } from '#/features/landing/components/LandingPage'
import { getLandingFn } from '#/features/landing/server/landing.fns'

export const Route = createFileRoute('/')({
  validateSearch: (input): { checkout?: boolean } =>
    input.checkout === true ? { checkout: true } : {},
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [session, landing] = await Promise.all([getAuthSessionFn(), getLandingFn()])
    if (session.authenticated)
      throw redirect({ to: deps.checkout ? '/account/subscription' : '/today' })
    return landing
  },
  component: LandingRoute,
})

function LandingRoute() {
  return <LandingPage result={Route.useLoaderData()} checkout={Route.useSearch().checkout} />
}
