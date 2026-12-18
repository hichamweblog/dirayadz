import { Link } from '@tanstack/react-router'
import { modes } from '#/features/learning/logic/path'
import type { getTodayFn } from '#/features/learning/server/units.fns'
import { formatArabicDateTime } from '#/lib/dates'
import { FirstVisitGuide } from './FirstVisitGuide'

type TodayData = Extract<Awaited<ReturnType<typeof getTodayFn>>, { ok: true }>['data']

export function TodaySections({ data }: { data: TodayData }) {
  const { continueLearning: last, suggestedUnit: next, metrics: m } = data
  const unit = last ?? next
  const hasActivity = m.readingCompletedUnits + m.practiceAttempts + m.dueCards + m.examAttempts > 0
  const rows = [
    ['القراءة', `${m.readingCompletedUnits} وحدة مكتملة القراءة`],
    [
      'التدريب',
      `${m.practiceAttempts} محاولة${m.practiceAttempts ? ` · دقّة الاختيار ${m.practiceAccuracy}%` : ''}`,
    ],
    ['الذاكرة', `${m.dueCards} بطاقة مستحقة`],
    ['الامتحان', `${m.examAttempts} محاولة · ${m.examNeedsReview} للمراجعة`],
  ]
  return (
    <div className="mx-auto max-w-[1120px] space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-chapter">دراستك اليوم</h1>
        <p className="text-base text-secondary">السنة الدراسية الحالية</p>
      </header>
      {!hasActivity && unit ? <FirstVisitGuide unitId={unit.unitId} /> : null}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0 space-y-6">
          {unit ? (
            <section className="overflow-hidden rounded-card border-2 border-text bg-surface shadow-hard">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-text bg-primary px-5 py-3 text-on-primary">
                <p className="text-base font-semibold">
                  الوحدة {String(unit.appNumber).padStart(2, '0')} ·{' '}
                  {last ? modes[last.tab] : 'بداية المسار'}
                </p>
                <span className="rounded-control border-2 border-text bg-accent-yellow px-2 py-0.5 text-[15px] font-bold text-text">
                  {last ? 'متابعة' : 'بداية'}
                </span>
              </div>
              <div className="p-5 sm:p-7">
                <h2 className="text-chapter leading-relaxed">{last?.unitTitle ?? next?.title}</h2>
                {last?.lastSeenAt && (
                  <p className="mt-3 text-base text-muted">
                    آخر زيارة: {formatArabicDateTime(last.lastSeenAt)}
                  </p>
                )}
                <Link
                  to="/units/$unitId"
                  params={{ unitId: unit.unitId }}
                  search={{ tab: last?.tab ?? 'overview', item: last?.itemId ?? undefined }}
                  className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center rounded-control border-2 border-text bg-accent-yellow px-6 font-semibold text-text shadow-hard-sm sm:w-auto"
                >
                  {last ? 'تابع من حيث توقفت' : 'استكشف الوحدة الأولى'} ←
                </Link>
              </div>
            </section>
          ) : (
            <p>لا توجد وحدة متاحة للبدء الآن. يمكنك مراجعة سجلّك أدناه.</p>
          )}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-text bg-surface p-5 shadow-hard-sm">
            <div>
              <h2 className="border-s-4 border-accent-yellow ps-3 text-2xl">مراجعة اليوم</h2>
              <p className="mt-1 text-base text-muted">
                {m.dueCards ? `${m.dueCards} بطاقة مستحقة` : 'لا توجد بطاقات مستحقة'}
                {m.newCardsBudget > 0 ? ` · حتى ${m.newCardsBudget} بطاقة جديدة` : ''}
              </p>
            </div>
            <Link
              to="/review"
              className="inline-flex min-h-12 items-center rounded-control border-2 border-text bg-secondary-soft px-5 font-semibold text-secondary shadow-hard-sm"
            >
              افتح المراجعة
            </Link>
          </section>
        </div>
        <aside className="space-y-6">
          <section className="rounded-card border-2 border-text bg-surface p-5 shadow-hard-sm">
            <h2 className="mb-3 border-s-4 border-accent-yellow ps-3 text-2xl">
              تقدّم السنة الدراسية
            </h2>
            {!hasActivity ? (
              <p className="mb-3 rounded-control border-2 border-border bg-surface-soft p-3 text-base leading-7">
                رحلتك تبدأ بخطوة صغيرة: افتح الوحدة المجانية وابدأ بالشرح.
              </p>
            ) : null}
            <dl className="divide-y-2 divide-border text-base">
              {rows.map(([title, value]) => (
                <div key={title} className="flex flex-wrap justify-between gap-2 py-3">
                  <dt className="font-semibold">{title}</dt>
                  <dd className="text-muted">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {last && next && (
            <Link
              to="/units/$unitId"
              params={{ unitId: next.unitId }}
              search={{ tab: 'overview' }}
              className="block rounded-control border-2 border-text bg-surface p-4 shadow-hard-sm transition hover:-translate-y-0.5 hover:shadow-hard"
            >
              <span className="block text-base text-muted">وحدة مقترحة</span>
              <span className="flex items-center justify-between gap-2 font-semibold text-link">
                {next.title}
                <span aria-hidden="true">←</span>
              </span>
            </Link>
          )}
          <Link className="block min-h-12 text-link underline" to="/units">
            فهرس الوحدات · {data.accessibleUnitCount} متاحة من {data.totalUnitCount}
          </Link>
          {!data.isOwner && !data.subscription?.isActive && (
            <Link
              to="/account/subscription"
              className="block min-h-12 text-base text-link underline"
            >
              تفاصيل اشتراك السنة الدراسية
            </Link>
          )}
        </aside>
      </div>
      {data.recent.length > 0 && (
        <section>
          <h2 className="text-2xl">وحدات زرتها مؤخرًا</h2>
          {data.recent.map((row) => (
            <Link
              key={row.unitId}
              to="/units/$unitId"
              params={{ unitId: row.unitId }}
              search={{ tab: row.tab, item: row.itemId ?? undefined }}
              className="flex flex-wrap justify-between gap-2 border-b border-border-soft py-4 text-link"
            >
              {row.title}
              <span className="text-base text-muted">
                {modes[row.tab]} · {row.at && formatArabicDateTime(row.at)}
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
