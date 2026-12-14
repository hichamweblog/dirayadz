import { Alert, EmptyState, SectionTitle } from '#/components/ui/primitives'
import { type ReviewCard, useCardReview } from '#/features/learning/hooks/use-card-review'
import type { MindmapNodeView } from '#/features/learning/server/review.fns'
import { formatArabicDateTime } from '#/lib/dates'
import { FlashcardStage, FsrsRatingBar } from './FlashcardStage'
import { InteractiveMindmap } from './InteractiveMindmap'
import { MemorizationDeck } from './MemorizationDeck'

type Mindmap = { title: string; rootTitle: string; nodes: MindmapNodeView[] } | null

export function ReviewPanel({
  mindmap,
  memorization,
  flashcards,
  counts,
}: {
  mindmap: Mindmap
  memorization: { id: string; body: string }[]
  flashcards: ReviewCard[]
  counts: {
    due: number
    fresh: number
    newBudget: number
    total: number
    nextDueAt: string | null
  }
}) {
  return (
    <div className="mx-auto max-w-[780px] space-y-8">
      {mindmap ? (
        <InteractiveMindmap
          title={mindmap.title}
          rootTitle={mindmap.rootTitle}
          nodes={mindmap.nodes}
        />
      ) : null}

      <MemorizationDeck items={memorization} />

      <section className="space-y-4">
        <SectionTitle
          title="بطاقات المراجعة"
          hint={`إجمالي الوحدة: ${counts.total} — مستحقة الآن: ${counts.due} — حصة الجديدة اليوم: ${counts.newBudget}`}
        />
        <FlashcardDeck cards={flashcards} totalCards={counts.total} nextDueAt={counts.nextDueAt} />
      </section>
    </div>
  )
}

function FlashcardDeck({
  cards,
  totalCards,
  nextDueAt,
}: {
  cards: ReviewCard[]
  totalCards: number
  nextDueAt: string | null
}) {
  const review = useCardReview(cards)

  if (!review.current) {
    return (
      <EmptyState
        title={review.reviewedCount > 0 ? 'أنهيت جلسة اليوم' : 'لا توجد بطاقات مستحقة الآن'}
        description={
          review.reviewedCount > 0
            ? `راجعت ${review.reviewedCount} بطاقة. عُد في الموعد المجدول أو انتقل إلى التدريب.`
            : totalCards > 0
              ? nextDueAt
                ? `كل بطاقاتك المجدولة في هذه الوحدة راجعتها مسبقاً. الموعد القادم: ${formatArabicDateTime(nextDueAt)}.`
                : 'اكتملت حصة البطاقات الجديدة لهذا اليوم. عُد غداً للمتابعة.'
              : 'لم تُنشر بطاقات لهذه الوحدة بعد.'
        }
      />
    )
  }

  return (
    <FlashcardStage
      front={review.current.front}
      back={review.current.back}
      flipped={review.flipped}
      onToggleFlip={review.toggleFlip}
      badge={{
        label: review.current.isNew ? 'بطاقة جديدة' : 'مستحقة',
        tone: review.current.isNew ? 'info' : 'warning',
      }}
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
  )
}
