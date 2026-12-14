import { Link } from '@tanstack/react-router'
import { Button } from '#/components/ui/primitives'
import type { LandingData } from '#/features/landing/server/landing.fns'
import { formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'

export function SeasonPass({
  season,
  priceDzd,
  signIn,
  loading,
}: {
  season: LandingData['season']
  priceDzd: number | null
  signIn: () => void
  loading: boolean
}) {
  return (
    <section aria-labelledby="pass-title" className="landing-section">
      <div className="landing-section-heading">
        <p className="landing-eyebrow">اشتراك موسم البكالوريا</p>
        <h2 id="pass-title">وصول كامل للمحتوى المدفوع خلال الموسم</h2>
      </div>
      <div className="landing-offer-grid">
        <div className="landing-pass-card">
          <p className="landing-pass-label">{season?.nameAr ?? 'اشتراك الموسم الدراسي'}</p>
          <p className="landing-pass-price">
            <bdi>{(priceDzd ?? 2000).toLocaleString('en-US')}</bdi>
            <span>دج فقط للموسم كامل</span>
          </p>
          <p className="landing-pass-detail">
            صلاحية الاشتراك حتى 30 جوان من الموسم النشط، لا 365 يوماً من تاريخ الشراء. يبقى حسابك
            محفوظاً، ويبدأ تقدمك الدراسي من جديد مع الموسم التالي.
          </p>
          {season ? (
            <p className="landing-pass-date">
              {season.messageAr ?? `ينتهي الاشتراك في ${formatArabicDate(season.endsOn)}.`}
            </p>
          ) : (
            <p className="landing-pass-date">لا يوجد موسم اشتراك نشط حالياً.</p>
          )}
          {season?.enrollmentOpen === false ? (
            <p className="landing-pass-status">
              الاشتراك غير متاح حالياً؛ يمكنك البدء بالوحدات المجانية.
            </p>
          ) : null}
          <Button size="lg" onClick={signIn} disabled={loading} className="mt-5 w-full sm:w-auto">
            {loading ? 'جارٍ التحويل…' : 'ابدأ بالوحدتين المجانيتين'}
          </Button>
        </div>

        <div className="landing-payment-card">
          <h3>طرق الدفع عند فتح الاشتراك</h3>
          <ul>
            <li>
              <strong>CCP أو BaridiMob</strong>
              <span>ارفع الوصل من حسابك، ثم تتم مراجعته يدوياً.</span>
            </li>
            <li>
              <strong>الدفع عند الاستلام</strong>
              <span>بطاقة تفعيل مطبوعة عبر Yalidine؛ يُفعّل الكود بعد تأكيد التسليم.</span>
            </li>
          </ul>
          <Link to="/units" className="landing-text-link">
            تعرّف على الوحدات
          </Link>
          {SUPPORT_LINKS.telegram ? (
            <a href={SUPPORT_LINKS.telegram} className="landing-text-link">
              تلغرام
            </a>
          ) : null}
          {SUPPORT_LINKS.whatsapp ? (
            <a href={SUPPORT_LINKS.whatsapp} className="landing-text-link">
              واتساب
            </a>
          ) : null}
          {SUPPORT_LINKS.email ? (
            <a href={`mailto:${SUPPORT_LINKS.email}`} className="landing-text-link">
              البريد الإلكتروني
            </a>
          ) : null}
        </div>
      </div>
    </section>
  )
}
