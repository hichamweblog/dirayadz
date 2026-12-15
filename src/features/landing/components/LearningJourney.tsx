import { BookIcon, CardsIcon, CheckIcon, LockIcon } from '#/components/layout/icons'

const DAILY_STEPS = [
  {
    Icon: BookIcon,
    title: 'افهم الدرس',
    detail: 'شرح مقسّم وأهداف واضحة قبل القراءة.',
  },
  {
    Icon: CardsIcon,
    title: 'راجع ما حان موعده',
    detail: 'بطاقات مراجعة متباعدة تساعدك على تثبيت ما تعلمته.',
  },
  {
    Icon: CheckIcon,
    title: 'تدرّب على سؤال',
    detail: 'تصحيح فوري وتعليل للإجابة، سواء أصبت أم أخطأت.',
  },
  {
    Icon: LockIcon,
    title: 'طبّق منهجية الإجابة',
    detail: 'حاول أولاً، ثم اكشف الإجابة النموذجية وقيّمها بنفسك.',
  },
]

export function LearningJourney() {
  return (
    <>
      <section aria-labelledby="journey-title" className="landing-section">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">خطة تعلّم قابلة للتطبيق</p>
          <h2 id="journey-title">كل جلسة تقرّبك من إجابة أوضح</h2>
          <p>معاينة لمسار التعلّم داخل الوحدة، من الفهم إلى التدريب على الإجابة.</p>
        </div>
        <ol className="landing-journey-grid">
          {DAILY_STEPS.map(({ Icon, title, detail }, index) => (
            <li key={title} className="landing-journey-step">
              <div className="mb-3 flex items-center gap-3">
                <span className="landing-step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="landing-step-icon" aria-hidden="true">
                  <Icon />
                </span>
              </div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="practice-title" className="landing-practice">
        <div className="landing-practice-copy">
          <p className="landing-eyebrow">التدريب والامتحان</p>
          <h2 id="practice-title">الإجابة تبدأ بمحاولتك</h2>
          <p>
            في التدريب، تحصل على التصحيح والتعليل بعد كل إجابة. وفي السؤال المفتوح، تكتب محاولتك
            أولاً، ثم تكشف النموذج وتقيّم إجابتك بنفسك.
          </p>
          <ul>
            <li>سؤال واحد في كل مرة، بلا تشتيت.</li>
            <li>مؤشرات القراءة والتدريب والذاكرة والامتحان منفصلة.</li>
          </ul>
        </div>
        <aside className="landing-answer-preview" aria-labelledby="landing-answer-title">
          <div className="landing-answer-top">
            <span>سؤال بكالوريا</span>
            <span className="landing-answer-tag">محاولتك أولاً</span>
          </div>
          <h3 id="landing-answer-title">كيف تبني إجابة منظّمة؟</h3>
          <div className="landing-answer-lines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <p>اكتب إجابتك، ثم اكشف النموذج عند الاستعداد.</p>
          <div className="landing-answer-action" aria-hidden="true">
            <span>كشف الإجابة النموذجية</span>
            <span className="landing-answer-lock">
              <LockIcon />
            </span>
          </div>
        </aside>
      </section>
    </>
  )
}
