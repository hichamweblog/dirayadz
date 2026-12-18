import { Link } from '@tanstack/react-router'
import type { getPathFn } from '../server/path.fns'

type Path = Extract<
  Extract<Awaited<ReturnType<typeof getPathFn>>, { ok: true }>['data'],
  { accessible: true }
>['path']

export function UnitPath({ path }: { path: Path }) {
  const completedTopics = path.topics.filter((topic) => topic.done).length
  const params = { unitId: path.unitId }
  const nextLabel =
    path.next === 'exam'
      ? 'أجب بمنهجية (البكالوريا)'
      : {
          lesson: 'تابع الشرح',
          review: 'راجع واحفظ',
          practice: 'ابدأ التدريب',
          exam: 'أجب بمنهجية',
        }[path.next]

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <section className="rounded-card border-2 border-border bg-surface-soft p-5 sm:p-6">
        {path.objective ? (
          <>
            <h2 className="text-xl text-primary">ماذا ستتعلّم؟</h2>
            <p className="mt-2 text-lg leading-8">{path.objective}</p>
          </>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-2 border-border pt-4">
          <div>
            <p className="text-muted">خطوتك المقترحة</p>
            <p className="mt-1 leading-7">
              {path.resume
                ? (path.topics.find((topic) => topic.id === path.item)?.title ?? nextLabel)
                : nextLabel}
            </p>
          </div>
          <Link
            to="/units/$unitId"
            params={params}
            search={{ tab: path.next, item: path.item }}
            className="inline-flex min-h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-5 font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
          >
            {nextLabel} ←
          </Link>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl">محاور الدرس</h2>
          <p className="text-base text-muted">
            أُنجز {completedTopics} من {path.topics.length} محورًا
          </p>
        </div>
        {path.topics.length ? (
          <ol className="mt-2 divide-y divide-border-soft">
            {path.topics.map((topic, index) => (
              <li key={topic.id}>
                <Link
                  className="flex min-h-12 items-start gap-3 py-3 leading-7 text-link hover:underline"
                  to="/units/$unitId"
                  params={params}
                  search={{ tab: 'lesson', item: topic.id }}
                >
                  <span className="shrink-0 font-semibold">
                    {topic.done ? (
                      <>
                        <span aria-hidden="true">✓</span>
                        <span className="sr-only">تمت القراءة</span>
                      </>
                    ) : (
                      index + 1
                    )}
                  </span>
                  {topic.title}
                </Link>
                {topic.check ? (
                  <Link
                    className="inline-flex min-h-12 items-center px-5 text-secondary underline"
                    to="/units/$unitId"
                    params={params}
                    search={topic.check}
                  >
                    تحقّق من فهم هذا المحور ←
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-base text-muted">ستظهر محاور الدرس هنا عند نشرها.</p>
        )}
      </section>
    </div>
  )
}
