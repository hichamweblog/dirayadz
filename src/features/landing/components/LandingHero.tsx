import { CheckIcon } from '#/components/layout/icons'
import { DotGrid } from '#/components/ui/Decorative'
import { Alert, Button } from '#/components/ui/primitives'
import { type BrandSettings, DEFAULT_BRAND_SETTINGS } from '#/features/admin/logic/settings'
import type { LandingUnit } from '../server/landing.fns'

const DIFFERENTIATORS = [
  {
    title: 'بإشراف أستاذ مختص:',
    detail: 'المادة العلمية والمنصة كاملة تُراجع وتُسيَّر من طرف أستاذ في العلوم الإسلامية.',
  },
  {
    title: 'الاسترجاع النشط:',
    detail: 'تسميع تفاعلي بالإخفاء وأنماط مختلفة من الأسئلة الفورية بدل القراءة السلبية.',
  },
  {
    title: 'التكرار المتباعد:',
    detail: 'جدولة ذكية تعيد لك البطاقة قبل لحظة النسيان فتبقى راسخة حتى نهاية السنة الدراسية.',
  },
  {
    title: 'منهجية البكالوريا:',
    detail: 'تفكيك الأسئلة + إجابة نموذجية + تنبيه المصحّح لكل سؤال لتتقن منهجية الإجابة.',
  },
] as const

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
          دروس العلوم الإسلامية للبكالوريا: تفهم المعنى، تحفظ الدرس، وتتعلّم منهجية الإجابة خطوة
          بخطوة — عبر منصة علمية تعتمد <strong>الاسترجاع النشط</strong> و
          <strong>التكرار المتباعد</strong> لتثبيت المعلومات حتى يوم الامتحان.
        </p>
        <div className="landing-actions">
          <Button size="lg" onClick={signIn} disabled={loading}>
            {loading ? (
              'جارٍ التحويل…'
            ) : (
              <>
                ابدأ مجانًا عبر <bdi dir="ltr">Google</bdi>
              </>
            )}
          </Button>
          <a
            className="landing-secondary-action"
            href={units.length ? '#curriculum' : '#method-title'}
          >
            {units.length ? 'استكشف الوحدات' : 'استكشف المنهجية'}
          </a>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className="landing-note" aria-label="مزايا البدء">
          <li>
            <CheckIcon className="size-5 shrink-0 text-primary" />
            <span>
              تسجيل فوري بـ <bdi dir="ltr">Google</bdi> فقط
            </span>
          </li>
          <li>
            <CheckIcon className="size-5 shrink-0 text-primary" />
            <span>دون طلب معلومات إضافية</span>
          </li>
          <li>
            <CheckIcon className="size-5 shrink-0 text-primary" />
            <span>الوحدتان 01 و02 مجانيتان بالكامل.</span>
          </li>
        </ul>
      </div>
      <aside
        aria-label="لماذا دِراية مختلفة"
        className="relative isolate overflow-hidden rounded-card border-2 border-text bg-accent-yellow p-6 text-text shadow-hard-lg sm:p-8"
      >
        <DotGrid className="pointer-events-none absolute -end-2 top-3 h-[68px] w-[84px] text-text/20" />
        <span className="inline-flex rounded-control border-2 border-text bg-surface px-3 py-1 text-base font-bold text-text">
          لماذا «دِراية» مختلفة؟
        </span>
        <p className="mt-4 text-base font-bold text-text">
          تبدأ مجانًا بتجريب الوحدة الأولى والثانية.
        </p>
        <ol className="mt-4 divide-y-2 divide-text/15 text-base">
          {DIFFERENTIATORS.map((item, i) => (
            <li className="flex items-start gap-3.5 py-3" key={item.title}>
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control border-2 border-text bg-surface font-heading text-[15px] font-extrabold text-text tabular">
                0{i + 1}
              </span>
              <span className="leading-7 text-text">
                <strong>{item.title}</strong> {item.detail}
              </span>
            </li>
          ))}
        </ol>
      </aside>
    </section>
  )
}
