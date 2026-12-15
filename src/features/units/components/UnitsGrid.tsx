import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { EmptyState, Field, inputClass } from '#/components/ui/primitives'
import { modes } from '#/features/learning/logic/path'
import type { UnitOverview } from '#/features/learning/server/units.fns'

export function UnitsGrid({ units }: { units: UnitOverview[] }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const q = query.trim()
  const filtered = units.filter(
    (u) =>
      (!filter ||
        (filter === 'visited' ? u.lastSeenAt : filter === 'free' ? u.isFree : u.accessible)) &&
      (!q ||
        u.title.includes(q) ||
        String(u.appNumber).padStart(2, '0').includes(q) ||
        u.officialUnitNumbers.includes(Number(q))),
  )
  return (
    <section className="mx-auto max-w-[980px] space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <Field label="ابحث في الوحدات">
          <input
            className={inputClass}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="العنوان أو رقم الوحدة الوزارية"
          />
        </Field>
        <Field label="عرض">
          <select className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">كل الوحدات</option>
            <option value="visited">سبق أن زرتها</option>
            <option value="available">المتاحة لي</option>
            <option value="free">المجانية</option>
          </select>
        </Field>
      </div>
      {!filtered.length ? (
        <EmptyState title="لا توجد وحدات مطابقة" description="جرّب عنوانًا آخر أو غيّر التصفية." />
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2">
          {filtered.map((u, index) => (
            <li
              key={u.id}
              className="rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-control border-2 border-text font-heading text-xl font-extrabold tabular ${
                    ['bg-accent-yellow', 'bg-accent-cyan', 'bg-surface-soft'][index % 3]
                  }`}
                >
                  {String(u.appNumber).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    to="/units/$unitId"
                    params={{ unitId: u.id }}
                    search={{ tab: 'overview' }}
                    className="flex min-h-12 flex-wrap items-baseline justify-between gap-2 text-link hover:underline"
                  >
                    <h2 className="text-[22px]">{u.title}</h2>
                    <span className="text-base">
                      {u.status === 'draft' ? 'مسودة · ' : ''}
                      {u.isFree ? 'مجانية' : u.accessible ? 'متاحة' : 'بالاشتراك'} ←
                    </span>
                  </Link>
                  {u.subtitle && <p className="text-base text-muted">{u.subtitle}</p>}
                  <p className="text-base text-muted">
                    الترقيم الوزاري: {u.officialUnitNumbers.join('، ')}
                    {u.lastTab && ` · آخر نشاط: ${modes[u.lastTab]}`}
                  </p>
                  {u.lastSeenAt && u.accessible && (
                    <details className="text-base">
                      <summary className="py-3 text-secondary">تقدّمي في الوحدة</summary>
                      <p>
                        القراءة: {u.readingCompleted ? 'مكتملة' : 'غير مكتملة'} · التدريب:{' '}
                        {u.practice.attempts ? `${u.practice.accuracy}%` : 'لم تبدأ'} · الذاكرة:{' '}
                        {u.cardsDue} مستحقة · الامتحان: {u.examAttempts} محاولة
                      </p>
                    </details>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
