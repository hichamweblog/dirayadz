import { Link } from '@tanstack/react-router'

const STEPS = [
  { tab: 'lesson', title: 'افهم', body: 'اقرأ شرح الدرس محورًا محورًا.' },
  { tab: 'review', title: 'احفظ', body: 'اختبر استرجاعك وراجع البطاقات.' },
  { tab: 'practice', title: 'تدرب', body: 'أجب عن سؤال وتعرّف إلى التعليل.' },
  { tab: 'exam', title: 'أجب بمنهجية', body: 'اكتب إجابتك ثم قارنها بالنموذج.' },
] as const

export function FirstVisitGuide({ unitId }: { unitId: string }) {
  return (
    <section aria-labelledby="first-visit-title" className="space-y-3">
      <div>
        <p className="text-base font-semibold text-primary">بداية هادئة، خطوة بخطوة</p>
        <h2 id="first-visit-title" className="text-xl">
          مسارك في كل وحدة
        </h2>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.tab}>
            <Link
              to="/units/$unitId"
              params={{ unitId }}
              search={{ tab: step.tab }}
              className="flex min-h-[92px] items-start gap-3 rounded-card border-2 border-border bg-surface p-3 text-text transition hover:border-text hover:bg-surface-soft"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-control border-2 border-text bg-accent-yellow font-bold tabular">
                0{index + 1}
              </span>
              <span>
                <strong className="block text-link">{step.title}</strong>
                <span className="text-base text-muted">{step.body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
