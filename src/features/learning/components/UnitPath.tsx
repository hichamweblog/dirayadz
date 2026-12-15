import { Link } from '@tanstack/react-router'
import { type Mode, modes } from '../logic/path'
import type { getPathFn } from '../server/path.fns'

type Path = Extract<
  Extract<Awaited<ReturnType<typeof getPathFn>>, { ok: true }>['data'],
  { accessible: true }
>['path']

export function UnitPath({ path: p }: { path: Path }) {
  const done = p.topics.filter((t) => t.done).length
  const params = { unitId: p.unitId }
  const details: Record<Mode, string> = {
    lesson: `قرأت ${done} من ${p.topics.length} محاور`,
    review: p.due ? `${p.due} بطاقات مستحقة الآن` : 'استرجع الأفكار بالبطاقات والملخّص',
    practice: `حاولت ${p.attempted} من ${p.practice} · أخطاء في آخر محاولة: ${p.wrong}`,
    exam: `حاولت كل أجزاء ${p.written} من ${p.writing} أسئلة · للمراجعة: ${p.review}`,
  }
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <div className="space-y-4">
        <section className="rounded-card border-2 border-border bg-surface-soft p-5 sm:p-6">
          {p.objective ? (
            <>
              <h2 className="text-xl text-primary">ماذا ستتعلّم؟</h2>
              <p className="mt-2 text-lg leading-8">{p.objective}</p>
            </>
          ) : null}
          <div className="mt-4 border-t-2 border-border pt-4">
            <p className="text-muted">{p.resume ? 'تابع من حيث توقفت' : 'خطوتك المقترحة'}</p>
            <p className="my-2 leading-7">
              {p.topics.find((t) => t.id === p.item)?.title ?? details[p.next]}
            </p>
            <Link
              to="/units/$unitId"
              params={params}
              search={{ tab: p.next, item: p.item }}
              className="mt-2 flex min-h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-4 font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
            >
              {p.next === 'exam' ? 'تدرّب للبكالوريا' : modes[p.next]} ←
            </Link>
          </div>
        </section>
        <section>
          <h2 className="text-xl">محاور الدرس</h2>
          <ol className="divide-y divide-border-soft">
            {p.topics.map((t, i) => (
              <li key={t.id}>
                <Link
                  className="flex min-h-12 items-start gap-3 py-3 leading-7 text-link hover:underline"
                  to="/units/$unitId"
                  params={params}
                  search={{ tab: 'lesson', item: t.id }}
                >
                  <span className="shrink-0 font-semibold">
                    {t.done ? (
                      <>
                        <span aria-hidden="true">✓</span>
                        <span className="sr-only">تمت القراءة</span>
                      </>
                    ) : (
                      i + 1
                    )}
                  </span>
                  {t.title}
                </Link>
                {t.check ? (
                  <Link
                    className="inline-flex min-h-12 items-center px-5 text-secondary underline"
                    to="/units/$unitId"
                    params={params}
                    search={t.check}
                  >
                    تحقّق من فهم هذا المحور ←
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="study-panel p-5">
        <h2 className="text-2xl">مسارك في الوحدة</h2>
        <p className="mt-1 text-muted">اختر أي نشاط، أو اتبع الخطوة المقترحة.</p>
        {p.preview ? (
          <p className="mt-3 rounded-control border-2 border-warning bg-warning-soft p-3 text-warning">
            معاينة المالك · أسئلة منشورة للطلبة المؤهلين: {p.published} من {p.practice + p.writing}
          </p>
        ) : null}
        <ol className="mt-3 divide-y divide-border-soft">
          {(Object.keys(modes) as Mode[]).map((tab, i) => (
            <li key={tab}>
              <Link
                to="/units/$unitId"
                params={params}
                search={{ tab }}
                className="flex items-center gap-3 py-4 hover:bg-surface-soft"
              >
                <span
                  className={`tabular grid size-10 shrink-0 place-items-center rounded-full border-2 border-text text-base font-semibold ${p.next === tab ? 'bg-primary text-on-primary' : 'bg-surface-soft text-secondary'}`}
                >
                  0{i + 1}
                </span>
                <span className="flex-1">
                  <strong className="block text-lg text-link">{modes[tab]}</strong>
                  <span className="leading-7 text-muted">{details[tab]}</span>
                </span>
                <span aria-hidden="true">←</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
