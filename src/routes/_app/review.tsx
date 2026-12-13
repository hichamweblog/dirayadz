import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Badge, Card, EmptyState } from '#/components/ui/primitives'
import { useCardReview } from '#/features/learning/hooks/use-card-review'
import { getReviewQueueFn } from '#/features/learning/server/review.fns'
import { RATING_LABELS } from '#/lib/fsrs/labels'

export const Route = createFileRoute('/_app/review')({
  loader: () => getReviewQueueFn(),
  component: ReviewCenterPage,
})

function ReviewCenterPage() {
  const result = Route.useLoaderData()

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
          <p className="mt-1 text-[17px] text-muted">
            {season.nameAr} — جدولة التكرار المتباعد تُحسب على الخادم وتُحفظ لكل موسم.
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone="warning">مستحقة: {dueCount}</Badge>
          <Badge tone="info">حصة الجديدة اليوم: {newBudget}</Badge>
        </div>
      </header>

      <ReviewSession cards={cards} />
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
            className="inline-flex h-12 items-center rounded-[8px] bg-primary px-5 text-[16px] font-semibold text-on-primary"
          >
            استعراض الوحدات
          </Link>
        }
      />
    )
  }

  return (
    <div className="mx-auto max-w-[680px] space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={review.current.isNew ? 'info' : 'warning'}>
              {review.current.isNew ? 'بطاقة جديدة' : 'مستحقة'}
            </Badge>
            {review.current.unitTitle ? <Badge>{review.current.unitTitle}</Badge> : null}
          </div>
          <span className="text-[15px] text-muted tabular">متبقي {review.remaining}</span>
        </div>

        <div className="rounded-[12px] bg-surface-soft p-4">
          <p className="text-[15px] font-semibold text-secondary">السؤال</p>
          <p className="lesson-prose mt-1 text-[19px]">{review.current.front}</p>
        </div>

        {review.revealed ? (
          <div className="rounded-[12px] border border-border p-4">
            <p className="text-[15px] font-semibold text-secondary">الإجابة</p>
            <p className="lesson-prose mt-1 text-[19px]">{review.current.back}</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void review.reveal()}
            className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-secondary px-5 text-[17px] font-semibold text-white"
          >
            أظهر الإجابة
          </button>
        )}

        {review.revealed ? (
          <div className="grid grid-cols-2 gap-2">
            {RATING_LABELS.map((rating) => (
              <button
                key={rating.value}
                type="button"
                disabled={review.submitting}
                onClick={() => void review.rate(rating.value)}
                className="flex min-h-[56px] flex-col items-center justify-center rounded-[8px] border-2 border-control-border px-2 text-[17px] font-semibold disabled:opacity-60"
              >
                {rating.label}
                <span className="text-[15px] font-normal text-muted">{rating.hint}</span>
              </button>
            ))}
          </div>
        ) : null}

        {review.error ? <Alert tone="danger">{review.error}</Alert> : null}
      </Card>
    </div>
  )
}
