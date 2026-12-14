import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { CheckIcon, LockIcon } from '#/components/layout/icons'
import { Badge, EmptyState, inputClass } from '#/components/ui/primitives'
import type { UnitOverview } from '#/features/learning/server/units.fns'

export function UnitsGrid({ units }: { units: UnitOverview[] }) {
  const [query, setQuery] = useState('')
  const normalized = query.trim()

  const filtered = normalized
    ? units.filter(
        (unit) =>
          unit.title.includes(normalized) ||
          String(unit.appNumber).includes(normalized) ||
          unit.officialUnitNumbers.some((n) => String(n) === normalized),
      )
    : units

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-[16px] font-semibold text-text" htmlFor="unit-search">
          ابحث في الوحدات
        </label>
        <input
          id="unit-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="اسم الوحدة أو رقمها"
          className={inputClass}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="لا توجد وحدات مطابقة"
          description={
            units.length === 0
              ? 'لم يُستورد المحتوى بعد. ستظهر الوحدات هنا بعد الاستيراد والمراجعة العلمية.'
              : 'جرّب كلمة أخرى أو رقم وحدة وزارية.'
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((unit) => (
            <li key={unit.id}>
              <UnitCard unit={unit} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function UnitCard({ unit }: { unit: UnitOverview }) {
  const body = (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-surface p-4 transition-colors hover:border-control-border">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tabular text-[15px] font-semibold text-muted">
            الوحدة {String(unit.appNumber).padStart(2, '0')}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {unit.status !== 'published' ? (
              <Badge tone="warning">{unit.status === 'draft' ? 'مسودة' : 'مؤرشفة'}</Badge>
            ) : null}
            {unit.isFree ? (
              <Badge tone="success">مجانية</Badge>
            ) : unit.accessible ? (
              <Badge tone="info">متاحة</Badge>
            ) : (
              <Badge tone="warning">
                <LockIcon className="h-4 w-4" /> بالاشتراك
              </Badge>
            )}
          </div>
        </div>
        <h2 className="mt-2 text-[19px] leading-8 font-semibold">{unit.title}</h2>
        {unit.subtitle ? <p className="mt-1 text-[15px] text-muted">{unit.subtitle}</p> : null}
        <p className="mt-1 text-[15px] text-muted">
          الوحدات الوزارية: {unit.officialUnitNumbers.join('، ')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[15px]">
        <Indicator label="القراءة" active={unit.readingCompleted} text="أُتمّت" idle="لم تُتم" />
        <Indicator
          label="التدريب"
          active={unit.practice.attempts > 0}
          text={`${unit.practice.accuracy}%`}
          idle="لم يبدأ"
        />
        <Indicator
          label="الذاكرة"
          active={unit.cardsDue > 0 || unit.lastSeenAt !== null}
          text={unit.cardsDue > 0 ? `${unit.cardsDue} مستحقة` : 'منتظمة'}
          idle="لم تبدأ"
        />
        <Indicator
          label="الامتحان"
          active={unit.examAttempts > 0}
          text={`${unit.examAttempts} محاولة`}
          idle="لم يبدأ"
        />
      </div>
    </div>
  )

  if (!unit.accessible) {
    return (
      <Link
        to="/account/subscription"
        className="block h-full rounded-[12px] focus-visible:outline-3"
        aria-label={`${unit.title} — يتطلب اشتراك موسم البكالوريا`}
      >
        {body}
      </Link>
    )
  }

  return (
    <Link
      to="/units/$unitId"
      params={{ unitId: unit.id }}
      search={{ tab: unit.lastTab ?? 'lesson' }}
      className="block h-full rounded-[12px]"
    >
      {body}
    </Link>
  )
}

function Indicator({
  label,
  active,
  text,
  idle,
}: {
  label: string
  active: boolean
  text: string
  idle: string
}) {
  return (
    <div className="rounded-[8px] bg-surface-soft px-2.5 py-2">
      <p className="text-[15px] text-muted">{label}</p>
      <p
        className={`mt-0.5 flex items-center gap-1 text-[15px] font-semibold ${active ? 'text-success' : 'text-muted'}`}
      >
        {active ? <CheckIcon className="h-4 w-4" /> : null}
        {active ? text : idle}
      </p>
    </div>
  )
}
