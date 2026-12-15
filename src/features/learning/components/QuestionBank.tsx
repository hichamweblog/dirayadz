import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button, inputClass } from '#/components/ui/primitives'
import { type Entry, formats, origins, states } from '../logic/path'
import { InlineFormattedText } from './lesson/BookSegments'

type Props = {
  entries: Entry[]
  units: { id: string; title_ar: string }[]
  owner: boolean
  sections: { id: string; unit_id: string; title: string }[]
}
const initial = { unitId: '', format: '', origin: '', state: '', year: '', tab: '' }

export function QuestionBank({ entries, units, owner, sections }: Props) {
  const [section, setSection] = useState('')
  const [filters, setFilters] = useState(initial)
  const [limit, setLimit] = useState(15)
  const titles = Object.fromEntries(units.map((u) => [u.id, u.title_ar]))
  const years = Object.fromEntries(
    entries.flatMap((e) => (e.year ? [[e.year, String(e.year)]] : [])),
  )
  const fields: [keyof typeof initial, string, Record<string, string>][] = [
    ['unitId', 'الوحدة', titles],
    ['tab', 'النشاط', { practice: 'طبّق', exam: 'تدرّب للبكالوريا' }],
    ['format', 'نوع السؤال', formats],
    ['origin', 'المرجع', origins],
    ['year', 'السنة', years],
    ['state', 'آخر محاولة', states],
  ]
  const topics = sections.filter(
    (s) => s.unit_id === filters.unitId && entries.some((e) => e.sectionIds.includes(s.id)),
  )
  const matches = entries.filter(
    (e) =>
      (!section || e.sectionIds.includes(section)) &&
      fields.every(([key]) => !filters[key] || String(e[key]) === filters[key]),
  )
  const published = matches.filter((e) => !e.draft).length
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[28px]">بنك الأسئلة</h1>
        <p className="mt-2 leading-7 text-muted">
          اختر سؤالًا من وحداتك المتاحة. يُحسب السؤال متعدد الأجزاء مرة واحدة، وتعتمد الحالة على آخر
          محاولة لكل جزء.
        </p>
      </header>
      <fieldset className="grid min-w-0 gap-3 rounded-card border-2 border-border bg-surface-soft p-4 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">تصفية الأسئلة</legend>
        {fields.map(([key, label, options]) => {
          const available = Object.entries(options).filter(([v]) =>
            entries.some((e) => String(e[key]) === v),
          )
          return available.length ? (
            <label key={key} className="flex min-w-0 flex-col gap-1">
              <span>{label}</span>
              <select
                className={inputClass}
                value={filters[key]}
                onChange={(e) => {
                  if (key === 'unitId') setSection('')
                  setFilters({ ...filters, [key]: e.target.value })
                  setLimit(15)
                }}
              >
                <option value="">الكل</option>
                {available.map(([v, text]) => (
                  <option key={v} value={v}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        })}
        {topics.length ? (
          <label className="min-w-0">
            المحاور المرتبطة
            <select
              value={section}
              className={inputClass}
              onChange={(e) => {
                setSection(e.target.value)
                setLimit(15)
              }}
            >
              <option value="">كل المحاور</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite">
          عدد الأسئلة: {matches.length}
          {owner
            ? ` · منها ${published} منشور للطلبة المؤهلين و${matches.length - published} ضمن المسودات`
            : null}
        </p>
        <Button
          tone="ghost"
          onClick={() => {
            setFilters(initial)
            setSection('')
            setLimit(15)
          }}
        >
          مسح الفلاتر
        </Button>
      </div>
      {!matches.length ? <p>لا توجد أسئلة بهذه المواصفات. جرّب تغيير أحد الفلاتر.</p> : null}
      <ol className="divide-y divide-border-soft overflow-hidden rounded-card border-2 border-border bg-surface">
        {matches.slice(0, limit).map((e) => (
          <li key={`${e.tab}:${e.id}`}>
            <Link
              preload={false}
              className="block space-y-2 p-4 hover:bg-surface-soft"
              to="/units/$unitId"
              params={{ unitId: e.unitId }}
              search={{ tab: e.tab, item: e.id }}
            >
              <p className="text-secondary">
                {e.draft ? 'مسودة · ' : null}
                {formats[e.format]} {e.year ?? ''} · {origins[e.origin]}
              </p>
              <p className="line-clamp-2 break-words text-xl leading-9">
                <InlineFormattedText text={e.prompt} />
              </p>
              <div className="flex flex-wrap justify-between gap-2 text-muted">
                <span>{titles[e.unitId]}</span>
                <span className="font-semibold text-link">{states[e.state]} · افتح السؤال ←</span>
              </div>
            </Link>
          </li>
        ))}
      </ol>
      {limit < matches.length ? (
        <Button onClick={() => setLimit((n) => n + 15)}>عرض المزيد</Button>
      ) : null}
    </div>
  )
}
