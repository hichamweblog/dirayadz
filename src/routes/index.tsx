import { createFileRoute, redirect } from '@tanstack/react-router'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { LandingPage } from '#/features/landing/components/LandingPage'
import { getLandingFn } from '#/features/landing/server/landing.fns'

export const Route = createFileRoute('/')({
  loader: async () => {
    const [session, landing] = await Promise.all([getAuthSessionFn(), getLandingFn()])
    if (session.authenticated) throw redirect({ to: '/today' })
    return landing
  },
  component: LandingRoute,
})

function LandingRoute() {
  return <LandingPage result={Route.useLoaderData()} />
}
