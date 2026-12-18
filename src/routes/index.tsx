import { createFileRoute, redirect } from '@tanstack/react-router'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { LandingPage } from '#/features/landing/components/LandingPage'
import { getLandingFn } from '#/features/landing/server/landing.fns'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'دِراية — تعلّم كيف تُجيب في العلوم الإسلامية' },
      {
        name: 'description',
        content:
          'منصة تحضير تفاعلية لبكالوريا الجزائر: افهم الدرس، استرجع المعلومات، تدرب، وأجب بمنهجية. ابدأ بالوحدتين المجانيتين.',
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: 'دِراية — تعلّم كيف تُجيب في العلوم الإسلامية' },
      {
        property: 'og:description',
        content:
          'افهم. احفظ. تدرب. أجب بمنهجية — تحضير تفاعلي للعلوم الإسلامية في بكالوريا الجزائر.',
      },
      { property: 'og:url', content: 'https://diraya.hichamdevpro.workers.dev/' },
      { name: 'twitter:card', content: 'summary' },
    ],
    links: [{ rel: 'canonical', href: 'https://diraya.hichamdevpro.workers.dev/' }],
  }),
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
