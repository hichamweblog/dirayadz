import { Link } from '@tanstack/react-router'
import { Alert, Button } from '#/components/ui/primitives'
import { canEnroll } from '#/features/billing/logic/checkout'
import { formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'
import { formatSchoolYearMessage } from '../logic/season-copy'
import type { LandingData } from '../server/landing.fns'

const questions = [
  [
    'هل المادة العلمية مضمونة التوافق مع المنهاج الرسمي؟',
    'نعم؛ المنصة تُراجع بإشراف أستاذ مختص في العلوم الإسلامية، وتُراعى فيها مطابقة المنهاج الرسمي المعتمد وتدقيق الشواهد.',
  ],
  [
    'هل يمكنني التجربة قبل الدفع؟',
    'بالتأكيد؛ الوحدتان 01 و02 مفتوحتان مجانًا بالكامل بجميع أركانهما الأربعة فور تسجيل الدخول بحساب Google.',
  ],
  [
    'متى يبدأ الوصول؟',
    'بعد تفعيل الاشتراك في حسابك. إنشاء الطلب أو رفع الوصل وحده لا يفتح الوحدات المدفوعة.',
  ],
  [
    'كيف أتابع طلبي؟',
    'من حسابي ← الاشتراك والدفع. إذا رُفض الوصل يظهر السبب ويمكنك تصحيح الإرسال. لا تكرّر التحويل عند تأخر المراجعة.',
  ],
  [
    'كيف أجدّد للسنة الدراسية التالية؟',
    'ينتهي الوصول بنهاية السنة الدراسية ولا يوجد اقتطاع تلقائي. عند فتح التسجيل للسنة التالية اشترك من حسابك نفسه. يبقى السجل السابق محفوظًا ويبدأ التقدّم والمراجعة من جديد.',
  ],
  [
    'هل يمكنني إهداء الاشتراك؟',
    'بعد قبول التحويل يمكنك نسخ الكود قبل تفعيله وإرساله للمستفيد. يُستخدم الكود مرة واحدة والحساب شخصي.',
  ],
]
export function SeasonPass({
  season,
  priceDzd,
  deliveryFeeDzd,
  units,
  signIn,
  loading,
  error,
}: Omit<LandingData, 'brand'> & { signIn: () => void; loading: boolean; error: string | null }) {
  const open = canEnroll(season, priceDzd)
  const seasonMessage = season
    ? formatSchoolYearMessage(season.messageAr, formatArabicDate(season.endsOn))
    : null
  return (
    <section id="subscription" aria-labelledby="pass-title" className="landing-section">
      <div className="landing-section-heading">
        <p className="landing-eyebrow">خيارات الوصول</p>
        <h2 id="pass-title">ابدأ مجانًا أو اشترك للسنة الدراسية</h2>
      </div>
      <div className="landing-offer-grid">
        <div className="landing-pass-card">
          <span className="mb-3 inline-flex rounded-control border-2 border-text bg-surface px-2.5 py-0.5 text-[15px] font-bold">
            اشتراك السنة الدراسية الكامل
          </span>
          <p className="landing-pass-label">وصول كامل حتى نهاية السنة الدراسية</p>
          {open && season && priceDzd !== null ? (
            <>
              <p className="landing-pass-price">
                <bdi>{priceDzd.toLocaleString('en-US')}</bdi> <span>دج فقط</span>
              </p>
              <p className="landing-pass-detail">
                <strong>تفعيل واحد دون تجديد تلقائي</strong> — وصول حتى نهاية السنة الدراسية.
              </p>
            </>
          ) : (
            <p className="my-4 font-semibold">الاشتراك غير متاح حاليًا.</p>
          )}
          <dl className="mt-5 divide-y divide-border-soft border-y-2 border-border text-base">
            <div className="py-3">
              <dt className="font-semibold">مجاني بعد الدخول</dt>
              <dd>جميع أنشطة الوحدتين 01 و02.</dd>
            </div>
            <div className="py-3">
              <dt className="font-semibold">اشتراك السنة الدراسية</dt>
              <dd>
                كل الوحدات المنشورة حاليًا ({units.length})، بما فيها الدروس والبطاقات والتدريب
                والتحضير الكتابي.
              </dd>
            </div>
          </dl>
          {open && (
            <Button className="mt-5 w-full flex-wrap" onClick={signIn} disabled={loading}>
              {loading ? (
                'جارٍ التحويل…'
              ) : (
                <>
                  متابعة الاشتراك عبر <bdi>Google</bdi>
                </>
              )}
            </Button>
          )}
          {error && <Alert tone="danger">{error}</Alert>}
          <p className="mt-3 text-base text-text">
            تراجع المبلغ والطريقة قبل إنشاء الطلب.{' '}
            <Link to="/terms" className="inline-flex min-h-12 items-center text-link underline">
              شروط الاشتراك
            </Link>
          </p>
        </div>
        <div className="landing-payment-card">
          <h3>كيف تدفع وتفعّل الاشتراك؟</h3>
          <ul>
            <li>
              <strong>
                <bdi>BaridiMob</bdi> أو <bdi>CCP</bdi>
              </strong>
              <span>
                أنشئ الطلب، ثم حوّل المبلغ وارفع الوصل من حسابك. بعد المراجعة اليدوية سيظهر لك زر
                «تفعيل اشتراكي».
              </span>
            </li>
            <li>
              <strong>بطاقة مع الدفع عند الاستلام</strong>
              <span>
                ادفع عند استلام البطاقة عبر <bdi>Yalidine</bdi>، ولا يُفعّل الاشتراك إلا بعد تأكيد
                التسليم.{' '}
                {open && deliveryFeeDzd === 0
                  ? 'التوصيل مجاني.'
                  : open && deliveryFeeDzd !== null
                    ? `رسوم التوصيل: ${deliveryFeeDzd.toLocaleString('en-US')} دج.`
                    : 'تظهر رسوم التوصيل بوضوح قبل تأكيد الطلب.'}
              </span>
            </li>
          </ul>
          <h3 className="mt-6">تحتاج إلى مساعدة؟</h3>
          {SUPPORT_LINKS.telegram && (
            <a className="landing-text-link" href={SUPPORT_LINKS.telegram}>
              تلغرام
            </a>
          )}
          {SUPPORT_LINKS.whatsapp && (
            <a className="landing-text-link" href={SUPPORT_LINKS.whatsapp}>
              واتساب
            </a>
          )}
          {SUPPORT_LINKS.email && (
            <a className="landing-text-link" href={`mailto:${SUPPORT_LINKS.email}`}>
              البريد الإلكتروني
            </a>
          )}
          {season ? (
            <p className="landing-pass-date">
              {seasonMessage ?? `ينتهي الوصول في ${formatArabicDate(season.endsOn)}.`}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mx-auto mt-12 max-w-reader space-y-2">
        <h3 className="pb-4 text-2xl">أسئلة متكررة</h3>
        {questions.map(([q, a]) => (
          <details
            key={q}
            className="rounded-control border-2 border-border bg-surface px-4 open:bg-surface-soft"
          >
            <summary className="min-h-12 cursor-pointer py-3 font-semibold text-text marker:text-primary">
              {q}
            </summary>
            <p className="pb-4 leading-8 text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
