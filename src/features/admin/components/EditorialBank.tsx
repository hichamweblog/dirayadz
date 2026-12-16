import { getRouteApi, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Field, inputClass } from '#/components/ui/primitives'
import { ALL_SELECTION_MODES } from '#/features/learning/logic/interactive-practice'
import { formats } from '#/features/learning/logic/path'
import { questionsFilter } from '../logic/queues'
import { STATUS_LABELS, STATUS_TONES } from '../logic/wysiwyg'
import { Pagination } from './Pagination'

const route = getRouteApi('/admin/questions')
export function EditorialBank() {
  const result = route.useLoaderData()
  const filters = route.useSearch()
  const navigate = route.useNavigate()
  const [selectedUnit, setSelectedUnit] = useState(filters.unit ?? '')
  const [selectedSection, setSelectedSection] = useState(filters.section ?? '')

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>
  const { rows, units, sections, concepts, total } = result.data
  const exam = filters.bank === 'exam'
  const types = exam ? (['bac', 'suggested', 'extraction'] as const) : ALL_SELECTION_MODES
  const visibleSections = selectedUnit
    ? sections.filter((s) => s.unit_id === selectedUnit)
    : sections
  const visibleConcepts = concepts.filter((c) => {
    if (selectedUnit && c.unit_id !== selectedUnit) return false
    if (selectedSection && c.section_id !== selectedSection) return false
    return true
  })

  return (
    <section className="space-y-5">
      <h1 className="text-chapter">بنك الأسئلة</h1>
      <nav aria-label="قسم الأسئلة" className="segments">
        {(['practice', 'exam'] as const).map((bank) => (
          <Link
            key={bank}
            to="/admin/questions"
            search={{ bank, unit: filters.unit, status: filters.status }}
            activeOptions={{ exact: true }}
            aria-current={(filters.bank ?? 'practice') === bank ? 'page' : undefined}
          >
            {bank === 'exam' ? 'الامتحان' : 'التدريب'}
          </Link>
        ))}
      </nav>
      <form
        key={JSON.stringify(filters)}
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault()
          const values = Object.fromEntries(
            Array.from(new FormData(e.currentTarget)).filter(([, v]) => v !== ''),
          )
          void navigate({
            search: questionsFilter.parse({
              ...values,
              bank: filters.bank,
              year: values.year ? Number(values.year) : undefined,
              difficulty: values.difficulty ? Number(values.difficulty) : undefined,
            }),
          })
        }}
      >
        <Field label="نص السؤال">
          <input
            name="query"
            type="search"
            maxLength={120}
            className={inputClass}
            defaultValue={filters.query}
          />
        </Field>
        <Field label="الوحدة">
          <select
            className={inputClass}
            name="unit"
            defaultValue={filters.unit ?? ''}
            onChange={(event) => {
              setSelectedUnit(event.target.value)
              setSelectedSection('')
            }}
          >
            <option value="">كل الوحدات</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title_ar}
              </option>
            ))}
          </select>
        </Field>
        <Field label="القسم">
          <select
            className={inputClass}
            name="section"
            defaultValue={filters.section ?? ''}
            onChange={(event) => setSelectedSection(event.target.value)}
          >
            <option value="">كل الأقسام</option>
            {visibleSections.map((s) => (
              <option key={s.id} value={s.id}>
                {selectedUnit ? s.title : `${s.unit_id} — ${s.title}`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="المفهوم">
          <select className={inputClass} name="concept" defaultValue={filters.concept ?? ''}>
            <option value="">كل المفاهيم</option>
            {visibleConcepts.map((c) => (
              <option key={c.id} value={c.id}>
                {selectedUnit ? c.title : `${c.unit_id} — ${c.title}`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="النشر">
          <select className={inputClass} name="status" defaultValue={filters.status}>
            <option value="">كل الحالات</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="النوع">
          <select className={inputClass} name="format" defaultValue={filters.format}>
            <option value="">كل الأنواع</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {formats[t as keyof typeof formats]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="المصدر">
          <input
            name="source"
            type="search"
            maxLength={120}
            defaultValue={filters.source}
            className={inputClass}
          />
        </Field>
        {exam ? (
          <Field label="السنة">
            <input
              name="year"
              type="number"
              min={1960}
              max={2100}
              defaultValue={filters.year}
              className={inputClass}
            />
          </Field>
        ) : (
          <Field label="الصعوبة (1–5)">
            <input
              name="difficulty"
              type="number"
              min={1}
              max={5}
              defaultValue={filters.difficulty}
              className={inputClass}
            />
          </Field>
        )}
        <Button type="submit">بحث وتصفية</Button>
        <Link
          className="inline-flex min-h-12 items-center text-link underline"
          to="/admin/questions"
          search={{ bank: filters.bank }}
          onClick={() => {
            setSelectedUnit('')
            setSelectedSection('')
          }}
        >
          مسح الفلاتر
        </Link>
      </form>
      <ol className="divide-y divide-border-soft rounded-card border-2 border-border bg-surface px-4">
        {rows.map((row) => (
          <li
            key={row.id}
            className="grid items-center gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto]"
          >
            <div className="min-w-0">
              <p className="text-muted">
                <bdi>{row.unitId}</bdi> · {formats[row.format as keyof typeof formats]} ·{' '}
                {row.level ?? '—'} · <bdi>{row.source || 'مصدر غير محدد'}</bdi>
              </p>
              <p className="line-clamp-2 font-semibold">{row.prompt}</p>
            </div>
            <div>
              <Badge tone={STATUS_TONES[row.status]}>{STATUS_LABELS[row.status]}</Badge>
            </div>
            <Link
              preload={false}
              className="inline-flex min-h-12 items-center text-link underline"
              to="/admin/units/$unitId"
              params={{ unitId: row.unitId }}
              search={{ entity: exam ? 'exam_question' : 'practice', itemId: row.id }}
            >
              فتح في المحرّر ←
            </Link>
          </li>
        ))}
        {!rows.length && (
          <li className="py-5">لا توجد أسئلة مطابقة. غيّر التصفية أو افتح الوحدة لإضافة سؤال.</li>
        )}
      </ol>
      <Pagination
        total={total}
        page={filters.page}
        onChange={(page) => void navigate({ search: { ...filters, page } })}
      />
    </section>
  )
}
