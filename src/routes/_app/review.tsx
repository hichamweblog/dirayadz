import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, EmptyState } from '#/components/ui/primitives'
import { FlashcardStage, FsrsRatingBar } from '#/features/learning/components/FlashcardStage'
import { ReviewSettingsCard } from '#/features/learning/components/ReviewSettingsCard'
import { useCardReview } from '#/features/learning/hooks/use-card-review'
import { getReviewQueueFn } from '#/features/learning/server/review.fns'

export const Route = createFileRoute('/_app/review')({
  loader: () => getReviewQueueFn(),
  component: ReviewCenterPage,
})

function ReviewCenterPage() {
  const result = Route.useLoaderData()
  const [showSettings, setShowSettings] = useState(false)

  if (!result.ok) {
    return (
      <Alert tone="warning" title="تعذّر تحميل المراجعة">
        {result.message}
      </Alert>
    )
  }

  const { cards, dueCount, newBudget, limits, season } = result.data
  return (
    <div className="space-y-5">
      <header className="review-center-header flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px]">المراجعة العامة (التكرار المتباعد)</h1>
          <p className="mt-1 text-[17px] text-muted">
            {season.nameAr} — تُجدول هنا بطاقاتك بذكاء لتظهر قبل أن تنساها، وفق العدد الذي تحدده
            يوميًا.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">مستحقة: {dueCount}</Badge>
          <Badge tone="info">حصة الجديدة المتبقية: {newBudget}</Badge>
          <Badge tone="neutral">
            الحد اليومي: {limits.dailyNew} جديدة · {limits.dailyMax} إجمالي
          </Badge>
          <Button
            type="button"
            size="sm"
            tone={showSettings ? 'primary' : 'secondary'}
            onClick={() => setShowSettings((open) => !open)}
          >
            {showSettings ? 'إخفاء الإعدادات' : 'إعدادات عدد البطاقات'}
          </Button>
        </div>
      </header>

      {showSettings ? (
        <ReviewSettingsCard
          initialDailyNew={limits.dailyNew}
          initialDailyMax={limits.dailyMax}
          onSaved={() => setShowSettings(false)}
          initiallyOpen
        />
      ) : null}

      <ReviewSession cards={cards} focusMode={!showSettings} />
    </div>
  )
}

function ReviewSession({
  cards,
  focusMode,
}: {
  focusMode: boolean
  cards: {
    id: string
    front: string
    back: string
    dueAt: string | null
    isNew: boolean
    unitId: string
    unitTitle: string
  }[]
}) {
  const review = useCardReview(cards)
  const currentCardId = review.current?.id

  useEffect(() => {
    if (typeof document === 'undefined' || !focusMode || !currentCardId) return
    document.body.dataset.studyFocus = 'true'
    return () => {
      delete document.body.dataset.studyFocus
    }
  }, [focusMode, currentCardId])

  if (!review.current) {
    return (
      <EmptyState
        title={review.reviewedCount > 0 ? 'أتممت جلسة اليوم' : 'لا توجد بطاقات مستحقة الآن'}
        description={
          review.reviewedCount > 0
            ? `راجعت ${review.reviewedCount} بطاقة. يعود ما تبقّى في موعده المجدول تلقائيًا.`
            : 'لم يحن موعد أي بطاقة بعد. يمكنك فتح وحدة واستعراض كل بطاقاتها دفعة واحدة من قسم «احفظ»، أو تعديل عدد البطاقات اليومية من الإعدادات أعلاه.'
        }
        action={
          <Link
            to="/units"
            className="inline-flex h-12 items-center rounded-control border-2 border-text bg-primary px-5 text-[16px] font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
          >
            استعراض الوحدات
          </Link>
        }
      />
    )
  }

  return (
    <div className="mx-auto max-w-[740px]">
      <Link className="study-focus-exit" to="/today">
        ← خروج من المراجعة
      </Link>
      <FlashcardStage
        front={review.current.front}
        back={review.current.back}
        flipped={review.flipped}
        onToggleFlip={review.toggleFlip}
        badge={{
          label: review.current.isNew ? 'بطاقة جديدة' : 'مستحقة',
          tone: review.current.isNew ? 'info' : 'warning',
        }}
        secondaryBadge={review.current.unitTitle || null}
        counterText={`متبقي ${review.remaining}`}
        footer={
          <>
            {review.revealed ? (
              <FsrsRatingBar
                disabled={review.submitting}
                onRate={(value) => void review.rate(value)}
              />
            ) : null}
            {review.error ? <Alert tone="danger">{review.error}</Alert> : null}
          </>
        }
      />
    </div>
  )
}
