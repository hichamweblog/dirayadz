import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, EmptyState } from '#/components/ui/primitives'
import { AllCardsReview } from '#/features/learning/components/AllCardsReview'
import { FlashcardStage, FsrsRatingBar } from '#/features/learning/components/FlashcardStage'
import { useCardReview } from '#/features/learning/hooks/use-card-review'
import {
  type AllReviewFlashcard,
  getAllReviewFlashcardsFn,
  getReviewQueueFn,
} from '#/features/learning/server/review.fns'
import { appErrorMessage } from '#/lib/errors'

export const Route = createFileRoute('/_app/review')({
  loader: () => getReviewQueueFn(),
  component: ReviewCenterPage,
})

function ReviewCenterPage() {
  const result = Route.useLoaderData()
  const [allCards, setAllCards] = useState<AllReviewFlashcard[] | null>(null)
  const [loadingAllCards, setLoadingAllCards] = useState(false)
  const [allCardsError, setAllCardsError] = useState<string | null>(null)

  async function loadAllCards() {
    if (loadingAllCards) return
    setLoadingAllCards(true)
    setAllCardsError(null)
    try {
      const response = await getAllReviewFlashcardsFn()
      if (!response.ok) {
        setAllCardsError(response.message)
      } else {
        setAllCards(response.data.cards)
      }
    } catch {
      setAllCardsError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setLoadingAllCards(false)
    }
  }

  if (!result.ok) {
    return (
      <Alert tone="warning" title="تعذّر تحميل المراجعة">
        {result.message}
      </Alert>
    )
  }

  const { cards, dueCount, newBudget, season } = result.data
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px]">المراجعة</h1>
          <p className="mt-1 text-[17px] text-muted">{season.nameAr} — راجع بطاقاتك المستحقة.</p>
        </div>
        <div className="flex gap-2">
          <Badge tone="warning">مستحقة: {dueCount}</Badge>
          <Badge tone="info">حصة الجديدة اليوم: {newBudget}</Badge>
        </div>
      </header>

      {allCards ? (
        <AllCardsReview
          cards={allCards}
          onExit={() => setAllCards(null)}
          badgeLabel="جميع البطاقات"
          emptyTitle="لا توجد بطاقات متاحة"
          emptyDescription="لا توجد بطاقات مراجعة متاحة حالياً."
          exitLabel="العودة إلى المراجعة"
        />
      ) : (
        <>
          <div className="space-y-3">
            <Button
              type="button"
              tone="secondary"
              disabled={loadingAllCards}
              onClick={() => void loadAllCards()}
            >
              {loadingAllCards ? 'جارٍ تحميل البطاقات…' : 'مراجعة جميع البطاقات المتاحة'}
            </Button>
            {allCardsError ? <Alert tone="danger">{allCardsError}</Alert> : null}
          </div>
          <ReviewSession cards={cards} />
        </>
      )}
    </div>
  )
}

function ReviewSession({
  cards,
}: {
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

  if (!review.current) {
    return (
      <EmptyState
        title={review.reviewedCount > 0 ? 'أتممت جلسة اليوم' : 'لا توجد بطاقات مستحقة'}
        description={
          review.reviewedCount > 0
            ? `راجعت ${review.reviewedCount} بطاقة. يعود ما تبقّى في موعده المجدول.`
            : 'لم يحن موعد أي بطاقة بعد. يمكنك فتح وحدة ومراجعة بطاقاتها، أو البدء ببطاقات جديدة من الوحدات المتاحة.'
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
