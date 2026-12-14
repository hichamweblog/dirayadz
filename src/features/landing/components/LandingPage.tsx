import { Link } from '@tanstack/react-router'
import { Brand } from '#/components/layout/Brand'
import { Alert, Button } from '#/components/ui/primitives'
import { useGoogleSignIn } from '#/features/auth/hooks/use-google-signin'
import { LandingCurriculum } from '#/features/landing/components/LandingCurriculum'
import { LandingHero } from '#/features/landing/components/LandingHero'
import { LandingMethod, LandingTrust } from '#/features/landing/components/LandingMethod'
import { LearningJourney } from '#/features/landing/components/LearningJourney'
import { SeasonPass } from '#/features/landing/components/SeasonPass'
import type { LandingData } from '#/features/landing/server/landing.fns'
import { SUPPORT_LINKS } from '#/lib/env'
import type { ActionResult } from '#/lib/errors'

export function LandingPage({ result }: { result: ActionResult<LandingData> }) {
  const { signIn, loading, error } = useGoogleSignIn()
  const units = result.ok ? result.data.units : []
  const season = result.ok ? result.data.season : null
  const priceDzd = result.ok ? result.data.priceDzd : null

  return (
    <div className="landing min-h-dvh">
      <header className="landing-header">
        <div className="landing-shell landing-header-content">
          <Brand subtitle="العلوم الإسلامية · بكالوريا الجزائر" />
          <nav aria-label="روابط الصفحة" className="landing-header-actions">
            {SUPPORT_LINKS.whatsapp ? (
              <a href={SUPPORT_LINKS.whatsapp} className="landing-header-support">
                الدعم
              </a>
            ) : null}
            <Button onClick={signIn} disabled={loading} className="shrink-0 whitespace-nowrap">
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

      <main className="landing-shell landing-main">
        <LandingHero signIn={signIn} loading={loading} error={error} />
        {!result.ok ? (
          <div className="landing-load-alert">
            <Alert tone="warning" title="تعذّر تحميل فهرس الوحدات">
              {result.message} يمكنك متابعة التسجيل، ثم إعادة المحاولة لاحقاً.
            </Alert>
          </div>
        ) : null}
        <LearningJourney />
        <LandingMethod />
        <LandingCurriculum units={units} />
        <LandingTrust />
        <SeasonPass season={season} priceDzd={priceDzd} signIn={signIn} loading={loading} />

        <section aria-labelledby="landing-final-title" className="landing-final-cta">
          <p className="landing-eyebrow">افهمها. أجب بثقة.</p>
          <h2 id="landing-final-title">افهم الدرس، ثم تدرّب على الإجابة</h2>
          <p>سجّل الدخول إلى دِراية وابدأ بالوحدتين المجانيتين.</p>
          <Button size="lg" onClick={signIn} disabled={loading}>
            {loading ? 'جارٍ التحويل…' : 'ابدأ مجاناً باستخدام Google'}
          </Button>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer-content">
          <p>
            دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر. ليست جهة رسمية ولا تضمن علامة معينة.
          </p>
          <Link to="/units">فهرس الوحدات</Link>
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
