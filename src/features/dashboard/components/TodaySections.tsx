import { Link } from '@tanstack/react-router'
import { BookIcon, CardsIcon, CheckIcon, ChevronIcon, SunIcon } from '#/components/layout/icons'
import { Badge, Card, SectionTitle } from '#/components/ui/primitives'

const TAB_LABELS: Record<string, string> = {
  lesson: 'الدرس',
  review: 'المراجعة',
  practice: 'التدريب',
  exam: 'الامتحان',
}

export function TodayGreeting({ name, seasonName }: { name: string | null; seasonName: string }) {
  const first = name?.split(' ')[0]
  return (
    <header className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <p className="text-[15px] font-semibold text-secondary">{seasonName}</p>
        <h1 className="mt-1 text-[28px]">مرحباً{first ? ` ${first}` : ''}</h1>
        <p className="mt-1 text-[17px] text-muted">افهم. حلّل. طبّق.</p>
      </div>
      <Badge tone="info">
        <SunIcon className="h-4 w-4" /> اليوم
      </Badge>
    </header>
  )
}

export function ContinueCard({
  continueLearning,
  suggested,
}: {
  continueLearning: {
    unitId: string
    unitTitle: string
    appNumber: number
    tab: 'lesson' | 'review' | 'practice' | 'exam'
  } | null
  suggested: { unitId: string; title: string; appNumber: number } | null
}) {
  if (continueLearning) {
    return (
      <Card className="border-primary/30 bg-surface-soft">
        <p className="text-[15px] font-semibold text-secondary">متابعة التعلّم</p>
        <h2 className="mt-1 text-[22px]">{continueLearning.unitTitle}</h2>
        <p className="mt-1 text-[16px] text-muted">
          الوحدة {String(continueLearning.appNumber).padStart(2, '0')} — آخر نشاط:{' '}
          {TAB_LABELS[continueLearning.tab]}
        </p>
        <Link
          to="/units/$unitId"
          params={{ unitId: continueLearning.unitId }}
          search={{ tab: continueLearning.tab }}
          className="mt-4 inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary sm:w-auto"
        >
          <ChevronIcon className="h-5 w-5" /> تابع من حيث توقفت
        </Link>
      </Card>
    )
  }

  if (suggested) {
    return (
      <Card className="border-primary/30 bg-surface-soft">
        <p className="text-[15px] font-semibold text-secondary">ابدأ الآن</p>
        <h2 className="mt-1 text-[22px]">{suggested.title}</h2>
        <p className="mt-1 text-[16px] text-muted">
          الوحدة {String(suggested.appNumber).padStart(2, '0')} — ابدأ بقراءة الدرس ثم المراجعة.
        </p>
        <Link
          to="/units/$unitId"
          params={{ unitId: suggested.unitId }}
          search={{ tab: 'lesson' }}
          className="mt-4 inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary sm:w-auto"
        >
          <BookIcon className="h-5 w-5" /> ابدأ الدرس
        </Link>
      </Card>
    )
  }

  return null
}

export function TodayMetrics({
  metrics,
}: {
  metrics: {
    dueCards: number
    newCardsBudget: number
    practiceAttempts: number
    practiceAccuracy: number
    readingCompletedUnits: number
    examAttempts: number
    examNeedsReview: number
  }
}) {
  const cards = [
    {
      key: 'reading',
      title: 'القراءة',
      value: `${metrics.readingCompletedUnits} وحدة`,
      hint: 'أتممت قراءتها — لا يعني الإتقان',
      Icon: BookIcon,
    },
    {
      key: 'practice',
      title: 'التدريب',
      value: `${metrics.practiceAttempts} محاولة`,
      hint: `دقة الإجابات ${metrics.practiceAccuracy}%`,
      Icon: CheckIcon,
    },
    {
      key: 'memory',
      title: 'الذاكرة',
      value: `${metrics.dueCards} مستحقة`,
      hint: `حصة اليوم: ${metrics.newCardsBudget} بطاقة جديدة`,
      Icon: CardsIcon,
    },
    {
      key: 'exam',
      title: 'الامتحان',
      value: `${metrics.examAttempts} محاولة`,
      hint: `${metrics.examNeedsReview} تحتاج مراجعة`,
      Icon: SunIcon,
    },
  ]

  return (
    <section aria-labelledby="metrics-title">
      <SectionTitle title="مؤشراتك" hint="مؤشرات منفصلة: القراءة ليست إتقاناً." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ key, title, value, hint, Icon }) => (
          <div key={key} className="rounded-[12px] border border-border p-4">
            <Icon className="h-5 w-5 text-primary" />
            <p className="mt-2 text-[15px] font-semibold text-muted">{title}</p>
            <p className="mt-0.5 text-[19px] font-semibold text-text tabular">{value}</p>
            <p className="mt-1 text-[15px] leading-6 text-muted">{hint}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ReviewPrompt({ dueCards, newBudget }: { dueCards: number; newBudget: number }) {
  if (dueCards === 0 && newBudget === 0) return null
  return (
    <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-[20px]">بطاقاتك المستحقة اليوم</h2>
        <p className="mt-1 text-[16px] text-muted">
          {dueCards > 0
            ? `لديك ${dueCards} بطاقة مستحقة، والنظام يضيف حتى ${newBudget} بطاقة جديدة.`
            : 'لا توجد بطاقات مستحقة، لكن يمكنك البدء بالبطاقات الجديدة المختارة اليوم.'}
        </p>
      </div>
      <Link
        to="/review"
        className="inline-flex h-[52px] items-center justify-center gap-2 rounded-[8px] bg-secondary px-6 text-[17px] font-semibold text-white"
      >
        <CardsIcon className="h-5 w-5" /> ابدأ المراجعة
      </Link>
    </Card>
  )
}
