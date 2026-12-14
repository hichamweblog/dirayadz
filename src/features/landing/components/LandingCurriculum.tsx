import { Link } from '@tanstack/react-router'
import { Badge } from '#/components/ui/primitives'
import type { LandingUnit } from '#/features/landing/server/landing.fns'

export function LandingCurriculum({ units }: { units: LandingUnit[] }) {
  return (
    <section aria-labelledby="units-title" className="landing-section">
      <div className="landing-section-heading landing-section-heading-row">
        <div>
          <p className="landing-eyebrow">الفهرس الدراسي</p>
          <h2 id="units-title">18 وحدة، مرتّبة حسب البرنامج الوزاري</h2>
          <p>تغطي الوحدات الـ18 الوحدات الوزارية الـ19؛ الوحدة 13 مدمجة ضمن الوحدة 12.</p>
        </div>
        <Link to="/units" className="landing-text-link">
          عرض الفهرس
        </Link>
      </div>

      {units.length > 0 ? (
        <ol className="landing-units-grid">
          {units.map((unit) => (
            <li key={unit.id} className="landing-unit-card">
              <div className="landing-unit-card-top">
                <span className="landing-unit-number">
                  الوحدة <bdi>{String(unit.appNumber).padStart(2, '0')}</bdi>
                </span>
                {unit.isFree ? <Badge tone="success">مجانية</Badge> : <Badge>بالموسم</Badge>}
              </div>
              <h3>{unit.title}</h3>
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
