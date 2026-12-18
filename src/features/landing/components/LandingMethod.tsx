import { Badge } from '#/components/ui/primitives'
import { DEFAULT_BRAND_SETTINGS } from '#/features/admin/logic/settings'

const PILLAR_STEPS = [
  {
    number: '01',
    title: 'افهم',
    body: 'شرح منظم بمحاور المنهاج الرسمي، شواهد شرعية مضبوطة، وجداول تمييز تمنع الخلط.',
  },
  {
    number: '02',
    title: 'احفظ',
    body: 'ملخص للتسميع، مخطط شجري تفاعلي، وبطاقات مراجعة تساعدك على تثبيت ما تعلمته.',
  },
  {
    number: '03',
    title: 'تدرب',
    body: '8 أنماط تفاعلية سريعة (اختيار، بنك كلمات، تصنيف، ربط…) بتعليل فوري.',
  },
  {
    number: '04',
    title: 'أجب بمنهجية',
    body: 'تحليل فعل الأمر، محاولتك الورقية أولًا، ثم الإجابة النموذجية وتقييمك الذاتي.',
  },
]

export function LandingMethod({
  methodTagline = DEFAULT_BRAND_SETTINGS.methodTaglineAr,
}: {
  methodTagline?: string
}) {
  return (
    <>
      <section aria-labelledby="science-title" className="landing-section">
        <div className="rounded-card border-2 border-border bg-surface-soft p-5 shadow-hard sm:p-8">
          <p className="landing-eyebrow">لماذا ينسى التلاميذ ما حفظوه بعد أسبوع واحد؟</p>
          <h2 id="science-title" className="mt-1 text-[22px] text-text sm:text-[26px]">
            لأن القراءة المتكررة للملخص تمنح «وهم الحفظ» لا الحفظ الحقيقي
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <article className="rounded-card border-2 border-border bg-surface p-5 shadow-hard-sm">
              <div className="mb-3">
                <Badge tone="info">الاسترجاع النشط</Badge>
              </div>
              <p className="text-base leading-8 text-text">
                بدل إعادة قراءة الصفحة مرات متكررة، تختبر ذاكرتك مباشرةً بإخفاء الكلمات المفتاحية
                وربط الأدلة وتصنيف الأحكام والفوائد؛ ويساعد الاسترجاع المتكرر على تثبيت المعلومة.
              </p>
            </article>
            <article className="rounded-card border-2 border-border bg-surface p-5 shadow-hard-sm">
              <div className="mb-3">
                <span className="inline-flex items-center rounded-full border-2 border-text bg-accent-yellow px-3 py-1 text-[15px] font-semibold text-text">
                  التكرار المتباعد
                </span>
              </div>
              <p className="text-base leading-8 text-text">
                بدل تكديس 18 وحدة ليلة الامتحان، تُجدول «دِراية» بطاقاتك تلقائيًا وتعرض لك يوميًا ما حان
                موعد مراجعته فقط — في دقائق يومية تحافظ على الدروس السابقة حيّة.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section aria-labelledby="method-title" className="landing-section">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">مسار التعلّم داخل كل وحدة</p>
          <h2 id="method-title">{methodTagline}</h2>
          <p>من فهم المعنى وتثبيته إلى إتقان صياغة إجابة البكالوريا خطوة بخطوة.</p>
        </div>
        <ol className="landing-method-grid">
          {PILLAR_STEPS.map((step) => (
            <li key={step.number} className="landing-method-card">
              <span className="landing-step-number" aria-hidden="true">
                {step.number}
              </span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}

export function LandingTrust() {
  return (
    <section aria-labelledby="trust-title" className="landing-trust">
      <div className="landing-trust-heading">
        <p className="landing-eyebrow">مصمّمة للبكالوريا الجزائرية</p>
        <h2 id="trust-title">وضوح في المحتوى، وصدق في التقدّم</h2>
      </div>
      <ul className="landing-trust-list">
        <li>
          <strong>18 وحدة تطبيقية</strong>
          <span>فهرس من 18 وحدة تطبيقية، مع إظهار أرقام الوحدات الوزارية المرتبطة بكل وحدة.</span>
        </li>
        <li>
          <strong>تقدّم منفصل لكل نشاط</strong>
          <span>القراءة والتدريب والذاكرة والامتحان لا تختلط في مؤشر واحد.</span>
        </li>
        <li>
          <strong>بداية بلا تعقيد</strong>
          <span>تسجيل Google فقط، والوحدتان 01 و02 مجانيتان للمستخدم المسجّل.</span>
        </li>
      </ul>
    </section>
  )
}
