const METHOD_STEPS = [
  {
    number: '01',
    title: 'افهم',
    body: 'ابدأ بشرح يوضّح المعنى، مع أهداف وأقسام تساعدك على بناء الفكرة.',
  },
  {
    number: '02',
    title: 'حلّل',
    body: 'قارن المفاهيم عبر جداول تمييز، ولاحظ ما يطلبه السؤال بدقة.',
  },
  {
    number: '03',
    title: 'طبّق',
    body: 'تدرّب، اقرأ التعليل، ثم جرّب كتابة إجابة بكالوريا بمنهجية.',
  },
]

export function LandingMethod() {
  return (
    <section aria-labelledby="method-title" className="landing-section">
      <div className="landing-section-heading">
        <p className="landing-eyebrow">طريقة التعلّم</p>
        <h2 id="method-title">افهم. حلّل. طبّق.</h2>
        <p>من شرح الفكرة إلى صياغة الإجابة، بخطوات مترابطة وواضحة.</p>
      </div>
      <ol className="landing-method-grid">
        {METHOD_STEPS.map((step) => (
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
          <span>مع توضيح دمج الوحدة الوزارية 13 ضمن الوحدة 12.</span>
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
