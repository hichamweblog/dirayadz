import { Link } from '@tanstack/react-router'
import { BookIcon, CardsIcon, CheckIcon, LockIcon } from '#/components/layout/icons'
import { Alert, Badge, Button } from '#/components/ui/primitives'

const FEATURES = [
  { Icon: BookIcon, title: 'درس واضح', body: 'شرح منظّم وأهداف لكل درس' },
  { Icon: CardsIcon, title: 'مراجعة ذكية', body: 'خرائط ذهنية وبطاقات متباعدة' },
  { Icon: CheckIcon, title: 'تدريب معلّل', body: 'تصحيح يشرح سبب الإجابة' },
  { Icon: LockIcon, title: 'تطبيق بكالوريا', body: 'محاولة ثم كشف النموذج' },
]

export function LandingHero({
  signIn,
  loading,
  error,
}: {
  signIn: () => void
  loading: boolean
  error: string | null
}) {
  return (
    <section className="landing-hero">
      <div className="landing-hero-copy">
        <Badge tone="info">العلوم الإسلامية · السنة الثالثة ثانوي</Badge>
        <h1 className="landing-title">
          دِراية: من الحفظ إلى <span className="landing-highlight">الإجابة المنهجية.</span>
        </h1>
        <p className="landing-tagline">افهم. احفظ. أجب بمنهجية.</p>
        <p className="landing-lead">
          دروس العلوم الإسلامية للبكالوريا: تفهم المعنى، تحفظ الدرس، وتتعلّم منهجية الإجابة خطوة
          بخطوة.
        </p>
        <p className="landing-campaign">تعلّم كيف تُجيب، لا ماذا تحفظ فقط.</p>
        <div className="landing-actions">
          <Button size="lg" onClick={signIn} disabled={loading}>
            {loading ? 'جارٍ التحويل…' : 'ابدأ مجاناً باستخدام Google'}
          </Button>
          <Link to="/units" className="landing-secondary-action">
            استكشف الوحدات
          </Link>
        </div>
        {error ? (
          <div className="mt-4">
            <Alert tone="danger" title="تعذّر تسجيل الدخول">
              {error}
            </Alert>
          </div>
        ) : null}
        <p className="landing-note">
          الوحدتان 01 و02 مجانيتان بعد تسجيل الدخول. لا نطلب الشعبة أو الولاية أو رقم الهاتف.
        </p>
      </div>

      <aside className="landing-feature-board" aria-labelledby="landing-board-title">
        <div className="landing-feature-board-head">
          <span className="landing-board-mark" aria-hidden="true">
            <BookIcon />
          </span>
          <div>
            <p className="landing-board-eyebrow">رحلة التعلّم</p>
            <p id="landing-board-title" className="landing-board-title">
              من الدرس إلى الإجابة
            </p>
          </div>
        </div>
        <ol className="landing-feature-list">
          {FEATURES.map(({ Icon, title, body }, index) => (
            <li key={title}>
              <span className="landing-feature-number">{index + 1}</span>
              <span className="landing-feature-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="landing-feature-copy">
                <strong>{title}</strong>
                <span>{body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="landing-board-caption">كل مرحلة لها هدفها وتقدّمها الخاص.</p>
      </aside>
    </section>
  )
}
