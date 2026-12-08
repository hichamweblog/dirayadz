import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReviewRating } from '#/lib/fsrs/engine'
import { runFsrsWorkerSmokeTest } from '#/lib/fsrs/smoke.fns'

export const Route = createFileRoute('/')({ component: Home })

const RATINGS: { value: ReviewRating; label: string }[] = [
  { value: 'again', label: 'نسيتها' },
  { value: 'hard', label: 'صعبة' },
  { value: 'good', label: 'جيدة' },
  { value: 'easy', label: 'سهلة' },
]

function Home() {
  const [output, setOutput] = useState<string>('اضغط على تقييم لاختبار الخادم')
  const [loading, setLoading] = useState(false)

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
    <main dir="rtl" className="mx-auto max-w-xl p-6 font-sans">
      <h1 className="text-2xl font-bold">بوابة التحقق التقني — دِراية</h1>
      <p className="mt-2 text-sm text-slate-600">
        اختبار Server Function + ts-fsrs على Cloudflare Workers
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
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

      <pre dir="ltr" className="mt-4 overflow-x-auto rounded-lg bg-slate-100 p-4 text-xs">
        {output}
      </pre>
    </main>
  )
}
