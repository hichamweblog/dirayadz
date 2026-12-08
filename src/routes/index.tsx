import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { getAuthSessionFn, signOutLocalFn } from '#/features/auth/server/auth.fns'
import type { ReviewRating } from '#/lib/fsrs/engine'
import { runFsrsWorkerSmokeTest } from '#/lib/fsrs/smoke.fns'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'

export const Route = createFileRoute('/')({
  loader: () => getAuthSessionFn(),
  component: GateVerificationPage,
})

const RATINGS: { value: ReviewRating; label: string }[] = [
  { value: 'again', label: 'نسيتها' },
  { value: 'hard', label: 'صعبة' },
  { value: 'good', label: 'جيدة' },
  { value: 'easy', label: 'سهلة' },
]

function GateVerificationPage() {
  const session = Route.useLoaderData()
  const router = useRouter()
  const [output, setOutput] = useState<string>('اضغط على تقييم لاختبار الخادم')
  const [loading, setLoading] = useState(false)

  async function handleGoogleSignIn() {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
  }

  async function handleSignOut() {
    await signOutLocalFn()
    await router.invalidate()
  }

  async function handleTest(rating: ReviewRating) {
    setLoading(true)
    try {
      const res = await runFsrsWorkerSmokeTest({ data: rating })
      setOutput(JSON.stringify(res, null, 2))
    } catch (error) {
      setOutput(error instanceof Error ? error.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main dir="rtl" className="mx-auto max-w-xl space-y-6 p-6 font-sans">
      <header>
        <h1 className="text-2xl font-bold">بوابة التحقق التقني — دِراية</h1>
        <p className="mt-1 text-sm text-slate-600">
          المرحلة 1: التحقق من Cloudflare Workers + ts-fsrs + Supabase SSR (Google PKCE)
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold">1. المصادقة والتحقق عبر getClaims()</h2>
        {session.authenticated ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="text-emerald-700">
              متصل: <bdi dir="ltr">{session.email}</bdi> (aal: {session.aal})
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-slate-300 px-4 py-2"
            >
              تسجيل الخروج المحلي
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="mt-3 rounded-lg bg-blue-900 px-4 py-2 text-white"
          >
            ابدأ مجاناً باستخدام Google
          </button>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold">2. اختبار ts-fsrs على الخادم</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {RATINGS.map((item) => (
            <button
              key={item.value}
              type="button"
              disabled={loading}
              onClick={() => handleTest(item.value)}
              className="rounded-lg bg-slate-800 px-4 py-2 text-white disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>
        <pre dir="ltr" className="mt-3 overflow-x-auto rounded-lg bg-slate-100 p-4 text-xs">
          {output}
        </pre>
      </section>
    </main>
  )
}
