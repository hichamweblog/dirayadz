import { useState } from 'react'
import { Badge } from '#/components/ui/primitives'
import type { LandingUnit } from '#/features/landing/server/landing.fns'

const INITIAL_UNIT_COUNT = 6

export function LandingCurriculum({ units }: { units: LandingUnit[] }) {
  const [showAll, setShowAll] = useState(false)
  const visibleUnits = showAll ? units : units.slice(0, INITIAL_UNIT_COUNT)
  const hasMoreUnits = units.length > INITIAL_UNIT_COUNT

  return (
    <section id="curriculum" aria-labelledby="units-title" className="landing-section">
      <div className="landing-section-heading landing-section-heading-row">
        <div>
          <p className="landing-eyebrow">الفهرس الدراسي</p>
          <h2 id="units-title">الوحدات المنشورة حاليًا: {units.length} من 18</h2>
          <p>تغطي الوحدات المنهاج الرسمي المعتمد في الجزائر وفق آخر التدرجات السنوية.</p>
        </div>
        <a href="#subscription" className="landing-text-link">
          قارن خيارات الوصول
        </a>
      </div>

      {units.length > 0 ? (
        <ol id="landing-unit-list" className="landing-units-grid">
          {visibleUnits.map((unit, index) => (
            <li key={unit.id} className="landing-unit-card">
              <div className="landing-unit-card-top">
                <span
                  className={`grid size-12 place-items-center rounded-control border-2 border-text font-heading text-xl font-extrabold tabular ${
                    ['bg-accent-yellow', 'bg-accent-cyan', 'bg-surface-soft'][index % 3]
                  }`}
                >
                  {String(unit.appNumber).padStart(2, '0')}
                </span>
                {unit.isFree ? <Badge tone="success">مجانية</Badge> : <Badge>ضمن الاشتراك</Badge>}
              </div>
              <h3 className="mt-4">{unit.title}</h3>
              {unit.officialUnitNumbers.length > 0 ? (
                <p className="mt-2 text-base text-muted">
                  الوحدات الوزارية: {unit.officialUnitNumbers.join('، ')}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="landing-empty">
          سيظهر فهرس الوحدات هنا بعد إتاحة المحتوى. يمكنك متابعة التسجيل للبدء بالوحدتين المجانيتين.
        </p>
      )}
      {hasMoreUnits && (
        <div className="landing-more-wrap">
          <button
            type="button"
            className="landing-more-button"
            aria-controls="landing-unit-list"
            aria-expanded={showAll}
            onClick={() => setShowAll((expanded) => !expanded)}
          >
            <span>{showAll ? 'عرض أقل' : 'المزيد من الوحدات'}</span>
            <svg
              aria-hidden="true"
              className={`size-5 transition-transform ${showAll ? 'rotate-180' : ''}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
    </section>
  )
}
