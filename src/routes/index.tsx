import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { Brand } from '#/components/layout/Brand'
import { BookIcon, CardsIcon, CheckIcon, LockIcon, SunIcon } from '#/components/layout/icons'
import { Alert, Badge, Button } from '#/components/ui/primitives'
import { useGoogleSignIn } from '#/features/auth/hooks/use-google-signin'
import { getAuthSessionFn } from '#/features/auth/server/auth.fns'
import { getLandingFn } from '#/features/landing/server/landing.fns'
import { formatArabicDate } from '#/lib/dates'
import { SUPPORT_LINKS } from '#/lib/env'

export const Route = createFileRoute('/')({
  loader: async () => {
    const [session, landing] = await Promise.all([getAuthSessionFn(), getLandingFn()])
    if (session.authenticated) throw redirect({ to: '/today' })
    return landing
  },
  component: LandingPage,
})

const METHOD = [
  { title: 'افهم', body: 'شرح منهجي مقسّم إلى أقسام وعقد معرفية، مع السند الشرعي في موضعه.' },
  { title: 'حلّل', body: 'جداول مقارنة وقواعد تمييز تجيب عن «ما الفرق؟» بدل الحفظ الأعمى.' },
  {
    title: 'طبّق',
    body: 'تدريب فوري وتصحيح معلَّل، ثم أسئلة بكالوريا مع الإجابة النموذجية بعد المحاولة.',
  },
]

function LandingPage() {
  const result = Route.useLoaderData()
  const { signIn, loading, error } = useGoogleSignIn()

  const units = result.ok ? result.data.units : []
  const season = result.ok ? result.data.season : null
  const price = result.ok ? result.data.priceDzd : null

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-3">
          <Brand subtitle="العلوم الإسلامية — بكالوريا" />
          <a
            href={SUPPORT_LINKS.whatsapp}
            className="text-[16px] font-semibold text-link underline decoration-2 underline-offset-4"
          >
            الدعم
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1248px] px-4 pb-20">
        <section className="grid items-center gap-8 py-10 md:grid-cols-2 md:py-16">
          <div>
            <Badge tone="info">
              <SunIcon className="h-4 w-4" /> السنة الثالثة ثانوي — جميع الشعب
            </Badge>
            <h1 className="mt-4 font-heading text-[34px] leading-[1.3] font-extrabold md:text-[46px]">
              افهمها.
              <span className="text-primary"> أجب بثقة.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[19px] leading-9 text-muted">
              دِراية منصة العلوم الإسلامية التي تحوّل الحفظ الآلي إلى فهم منهجي: شرحٌ مفصّل، خرائط
              ذهنية، بطاقات مراجعة متباعدة، وتدريب على صياغة الإجابة كما يطلبها امتحان البكالوريا.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" onClick={signIn} disabled={loading} className="sm:min-w-[280px]">
                {loading ? 'جارٍ التحويل…' : 'ابدأ مجاناً باستخدام Google'}
              </Button>
              <Button size="lg" tone="secondary" onClick={signIn} disabled={loading}>
                لديّ حساب — الدخول
              </Button>
            </div>
            {error ? (
              <div className="mt-4">
                <Alert tone="danger" title="تعذّر تسجيل الدخول">
                  {error}
                </Alert>
              </div>
            ) : null}
            <p className="mt-4 text-[15px] text-muted">
              لا نطلب الشعبة ولا الولاية ولا رقم الهاتف. الوحدتان 01 و02 مجانيتان بالكامل.
            </p>
          </div>

          <div className="rounded-[12px] border border-border bg-surface-soft p-5">
            <p className="text-[15px] font-semibold text-secondary">تجربة الوحدة</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[
                { Icon: BookIcon, title: 'الدرس', body: 'أقسام قابلة للطي وجداول تمييز' },
                { Icon: CardsIcon, title: 'المراجعة', body: 'خريطة ذهنية وبطاقات FSRS' },
                { Icon: CheckIcon, title: 'التدريب', body: 'تصحيح وتعليل بعد كل إجابة' },
                { Icon: LockIcon, title: 'الامتحان', body: 'أسئلة بكالوريا سابقة ونماذج' },
              ].map(({ Icon, title, body }) => (
                <div key={title} className="rounded-[12px] border border-border bg-canvas p-4">
                  <Icon className="h-6 w-6 text-primary" />
                  <p className="mt-2 text-[17px] font-semibold text-text">{title}</p>
                  <p className="mt-1 text-[15px] leading-6 text-muted">{body}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[15px] leading-7 text-muted">
              الطالب يقرأ ثم يراجع ثم يتدرّب ثم يمتحن — ومؤشرات كل نشاط تُعرض منفصلة، دون خلط القراءة
              بالإتقان.
            </p>
          </div>
        </section>

        {!result.ok ? (
          <div className="mb-8">
            <Alert tone="warning" title="تعذّر تحميل فهرس الوحدات">
              {result.message} يمكنك المتابعة إلى تسجيل الدخول، وسيُعاد التحميل تلقائياً.
            </Alert>
          </div>
        ) : null}

        <section aria-labelledby="method-title" className="py-10">
          <h2 id="method-title" className="text-[28px]">
            المنهج: افهم. حلّل. طبّق.
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {METHOD.map((step, index) => (
              <article key={step.title} className="rounded-[12px] border border-border p-5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent-yellow font-heading text-[18px] font-extrabold text-text">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-[21px]">{step.title}</h3>
                <p className="mt-1 text-[17px] leading-8 text-muted">{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="units-title" className="py-10">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="units-title" className="text-[28px]">
                الوحدات الـ18 للبرنامج الوزاري
              </h2>
              <p className="mt-1 text-[16px] text-muted">
                19 وحدة وزارية، الوحدة 13 مدمجة داخل الوحدة 12 كما في البرنامج الرسمي.
              </p>
            </div>
            <Link
              to="/units"
              className="text-[16px] font-semibold text-link underline decoration-2 underline-offset-4"
            >
              عرض الفهرس
            </Link>
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {units.map((unit) => (
              <li key={unit.id} className="rounded-[12px] border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="tabular text-[15px] font-semibold text-muted">
                    الوحدة {String(unit.appNumber).padStart(2, '0')}
                  </span>
                  {unit.isFree ? <Badge tone="success">مجانية</Badge> : <Badge>بالاشتراك</Badge>}
                </div>
                <p className="mt-2 text-[17px] font-semibold leading-8 text-text">{unit.title}</p>
                <p className="mt-1 text-[15px] text-muted">
                  الوحدات الوزارية: {unit.officialUnitNumbers.join('، ')}
                </p>
              </li>
            ))}
          </ol>
          {units.length === 0 ? (
            <p className="mt-4 rounded-[12px] border border-dashed border-border p-5 text-center text-[16px] text-muted">
              سيظهر الفهرس بعد استيراد المحتوى ومراجعته علمياً.
            </p>
          ) : null}
        </section>

        <section aria-labelledby="price-title" className="py-10">
          <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <div className="rounded-[12px] border border-border p-6">
              <h2 id="price-title" className="text-[28px]">
                اشتراك موسم البكالوريا
              </h2>
              <p className="mt-2 text-[17px] leading-8 text-muted">
                صلاحية الاشتراك حتى 30 جوان من الموسم الدراسي، لا 365 يوماً من تاريخ الشراء. يبقى
                حسابك محفوظاً بعد نهاية الموسم، ويبدأ تقدمك في الموسم الجديد من جديد.
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <span className="font-heading text-[40px] font-extrabold text-primary tabular">
                  {price ? price.toLocaleString('en-US') : '2,000'}
                </span>
                <span className="pb-2 text-[17px] text-muted">دج للموسم كامل</span>
              </div>
              {season ? (
                <p className="mt-2 text-[15px] text-muted">
                  {season.messageAr ?? `ينتهي الاشتراك في ${formatArabicDate(season.endsOn)}.`}
                </p>
              ) : null}
            </div>
            <div className="rounded-[12px] border border-border bg-surface-soft p-6">
              <h3 className="text-[21px]">طرق الدفع</h3>
              <ul className="mt-3 space-y-2 text-[16px] leading-7 text-text">
                <li>• CCP / BaridiMob: رفع الوصل داخل حسابك ثم مراجعة يدوية.</li>
                <li>• الدفع عند الاستلام عبر Yalidine (بطاقة تفعيل مطبوعة).</li>
              </ul>
              <p className="mt-3 text-[15px] leading-7 text-muted">
                كود التفعيل يُرسل لك بعد الموافقة، ويمكن تفعيل الاشتراك مباشرة بزر واحد.
              </p>
              <a
                href={SUPPORT_LINKS.telegram}
                className="mt-4 inline-flex min-h-12 items-center font-semibold text-link underline decoration-2 underline-offset-4"
              >
                الدعم على تلغرام
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1248px] flex-col gap-2 px-4 py-6 text-[15px] text-muted md:flex-row md:items-center md:justify-between">
          <p>
            دِراية — مادة العلوم الإسلامية، بكالوريا الجزائر. ليست جهة رسمية ولا تضمن علامة معينة.
          </p>
          <p dir="ltr" className="text-start">
            <bdi>dirayadz.com</bdi>
          </p>
        </div>
      </footer>
    </div>
  )
}
