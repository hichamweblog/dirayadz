import { Link } from '@tanstack/react-router'
import { Brand } from '#/components/layout/Brand'
import { CornerFrame } from '#/components/ui/Decorative'
import { Alert, Button } from '#/components/ui/primitives'
import { DEFAULT_BRAND_SETTINGS } from '#/features/admin/logic/settings'
import { useGoogleSignIn } from '#/features/auth/hooks/use-google-signin'
import { LandingCurriculum } from '#/features/landing/components/LandingCurriculum'
import { LandingHero } from '#/features/landing/components/LandingHero'
import { LandingMethod } from '#/features/landing/components/LandingMethod'
import { SeasonPass } from '#/features/landing/components/SeasonPass'
import { cleanLandingFooterNote } from '#/features/landing/logic/landing-copy'
import type { LandingData } from '#/features/landing/server/landing.fns'
import { SUPPORT_LINKS } from '#/lib/env'
import type { ActionResult } from '#/lib/errors'

export function LandingPage({
  result,
  checkout,
}: {
  result: ActionResult<LandingData>
  checkout?: boolean
}) {
  const { signIn, subscribe, loading, error } = useGoogleSignIn()
  const brand = result.ok ? result.data.brand : DEFAULT_BRAND_SETTINGS
  const units = result.ok ? result.data.units : []
  const season = result.ok ? result.data.season : null
  const priceDzd = result.ok ? result.data.priceDzd : null

  return (
    <div className="landing min-h-dvh">
      <a href="#main-content" className="skip-link">
        تجاوز إلى المحتوى الرئيسي
      </a>
      <header className="landing-header">
        <div className="landing-shell landing-header-content">
          <Brand subtitle={brand.subtitleAr} />
          <nav aria-label="روابط الصفحة" className="landing-header-actions">
            <a href="#subscription" className="landing-text-link">
              الاشتراك
            </a>
            {SUPPORT_LINKS.whatsapp ? (
              <a
                href={SUPPORT_LINKS.whatsapp}
                aria-label="الدعم عبر واتساب"
                className="landing-header-support"
              >
                الدعم
              </a>
            ) : null}
            <Button
              onClick={checkout ? subscribe : signIn}
              disabled={loading}
              className="shrink-0 whitespace-nowrap"
            >
              {loading ? (
                <>
                  <span className="sm:hidden">جارٍ…</span>
                  <span className="hidden sm:inline">جارٍ التحويل…</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">دخول</span>
                  <span className="hidden sm:inline">تسجيل الدخول</span>
                </>
              )}
            </Button>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="landing-shell landing-main">
        {checkout && (
          <div className="pt-5">
            <Alert title="سجّل الدخول لمتابعة الاشتراك">
              <p>بعد تسجيل الدخول يمكنك متابعة آخر طلب أو مراجعة الباقة.</p>
              <Button className="mt-3" onClick={subscribe} disabled={loading}>
                متابعة طلباتي عبر <bdi>Google</bdi>
              </Button>
            </Alert>
          </div>
        )}
        <LandingHero signIn={signIn} loading={loading} error={error} units={units} brand={brand} />
        {!result.ok ? (
          <div className="landing-load-alert">
            <Alert tone="warning" title="تعذّر تحميل فهرس الوحدات">
              {result.message} يمكنك متابعة التسجيل، ثم إعادة المحاولة لاحقاً.
            </Alert>
          </div>
        ) : null}
        <LandingMethod methodTagline={brand.methodTaglineAr} />
        {result.ok && <LandingCurriculum units={units} />}
        <SeasonPass
          season={season}
          priceDzd={priceDzd}
          signIn={subscribe}
          loading={loading}
          units={units}
          deliveryFeeDzd={result.ok ? result.data.deliveryFeeDzd : null}
          error={error}
        />

        <section
          aria-labelledby="landing-final-title"
          className="landing-final-cta relative isolate overflow-hidden pt-12 sm:pt-8"
        >
          <CornerFrame className="pointer-events-none absolute -end-2 bottom-3 size-20 text-on-primary/10 sm:size-28" />
          <p className="landing-eyebrow">
            {brand.promiseLeadAr} {brand.promiseHighlightAr}
          </p>
          <h2 id="landing-final-title" className="pe-10 sm:pe-0">
            جاهز لتحويل حفظك إلى إجابة بكالوريا منهجية؟
          </h2>
          <p>جرّب الوحدتين 01 و02 مجانًا الآن واكتشف الفرق من أول جلسة.</p>
          <Button tone="yellow" size="lg" className="flex-wrap" onClick={signIn} disabled={loading}>
            {loading ? (
              'جارٍ التحويل…'
            ) : (
              <>
                ابدأ مجانًا عبر <bdi dir="ltr">Google</bdi>
              </>
            )}
          </Button>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer-content">
          <p>{cleanLandingFooterNote(brand.footerNoteAr)}</p>
          <a href="#curriculum">فهرس الوحدات</a>
          <Link to="/privacy">سياسة الخصوصية</Link>
          <Link to="/terms">شروط الاستخدام</Link>
          <p dir="ltr" className="landing-domain">
            <bdi>dirayadz.com</bdi>
          </p>
        </div>
      </footer>
    </div>
  )
}
