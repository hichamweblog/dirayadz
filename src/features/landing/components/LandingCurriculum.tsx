import { Badge } from '#/components/ui/primitives'
import type { LandingUnit } from '#/features/landing/server/landing.fns'

export function LandingCurriculum({ units }: { units: LandingUnit[] }) {
  return (
    <section id="curriculum" aria-labelledby="units-title" className="landing-section">
      <div className="landing-section-heading landing-section-heading-row">
        <div>
          <p className="landing-eyebrow">الفهرس الدراسي</p>
          <h2 id="units-title">الوحدات المنشورة حاليًا: {units.length} من 18</h2>
          <p>تغطي الوحدات الـ18 الوحدات الوزارية الـ19؛ الوحدة 13 مدمجة ضمن الوحدة 12.</p>
        </div>
        <a href="#subscription" className="landing-text-link">
          قارن خيارات الوصول
        </a>
      </div>

      {units.length > 0 ? (
        <ol className="landing-units-grid">
          {units.map((unit, index) => (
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
              <p>
                الوحدات الوزارية: <bdi>{unit.officialUnitNumbers.join('، ')}</bdi>
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="landing-empty">
          سيظهر فهرس الوحدات هنا بعد إتاحة المحتوى. يمكنك متابعة التسجيل للبدء بالوحدتين المجانيتين.
        </p>
      )}
    </section>
  )
}
