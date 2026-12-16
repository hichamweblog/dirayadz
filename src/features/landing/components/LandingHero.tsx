import { GeoStar } from '#/components/ui/Decorative'
import { Alert, Button } from '#/components/ui/primitives'
import { type BrandSettings, DEFAULT_BRAND_SETTINGS } from '#/features/admin/logic/settings'
import type { LandingUnit } from '../server/landing.fns'

export function LandingHero({
  signIn,
  loading,
  error,
  units,
  brand = DEFAULT_BRAND_SETTINGS,
}: {
  signIn: () => void
  loading: boolean
  error: string | null
  units: LandingUnit[]
  brand?: BrandSettings
}) {
  const first = units.find((unit) => unit.isFree)
  return (
    <section className="landing-hero">
      <div className="landing-hero-copy">
        <p className="landing-eyebrow">{brand.heroEyebrowAr}</p>
        <h1 className="landing-title">
          {brand.promiseLeadAr}
          <br />
          <span className="landing-highlight">{brand.promiseHighlightAr}</span>
        </h1>
        <p className="landing-lead max-w-lg">
          اقرأ الدرس، وثبّت أفكاره بالمراجعة المتباعدة، ثم تدرّب على بناء إجابة البكالوريا خطوة بخطوة.
        </p>
        <div className="landing-actions">
          <Button size="lg" onClick={signIn} disabled={loading}>
            {loading ? (
              'جارٍ التحويل…'
            ) : (
              <>
                ابدأ مجانًا باستخدام <bdi>Google</bdi>
              </>
            )}
          </Button>
          <a
            className="landing-secondary-action"
            href={units.length ? '#curriculum' : '#subscription'}
          >
            {units.length ? 'استكشف الوحدات' : 'تفاصيل الاشتراك'}
          </a>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        <p className="landing-note">الوحدتان 01 و02 مجانيتان بعد تسجيل الدخول.</p>
      </div>
      {first && (
        <aside
          aria-label="بداية المنهج"
          className="relative isolate overflow-hidden rounded-card border-2 border-text bg-accent-yellow p-6 text-text shadow-hard-lg sm:p-8"
        >
          <GeoStar className="pointer-events-none absolute -end-8 -top-8 size-32 text-accent-cyan" />
          <span className="inline-flex rounded-control border-2 border-text bg-surface px-3 py-1 text-base font-bold">
            من كتاب دِراية
          </span>
          <p className="mt-4 text-base font-semibold">
            الوحدة <bdi>{String(first.appNumber).padStart(2, '0')}</bdi>
          </p>
          <h2 className="my-5 text-chapter leading-relaxed">{first.title}</h2>
          <ol className="divide-y-2 divide-text/15 text-base">
            {[
              'اقرأ الشرح والشواهد',
              'استرجع الأفكار بالبطاقات',
              'أجب واقرأ التعليل',
              'قارن إجابتك بالنموذج',
            ].map((line, i) => (
              <li className="flex items-center gap-4 py-3" key={line}>
                <span className="grid size-8 shrink-0 place-items-center rounded-control border-2 border-text bg-surface font-heading text-[15px] font-extrabold tabular">
                  0{i + 1}
                </span>
                {line}
              </li>
            ))}
          </ol>
        </aside>
      )}
    </section>
  )
}
