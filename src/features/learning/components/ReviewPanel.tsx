import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button, EmptyState, SectionTitle } from '#/components/ui/primitives'
import { type ReviewCard, useCardReview } from '#/features/learning/hooks/use-card-review'
import { getAllUnitFlashcardsFn, type MindmapNodeView } from '#/features/learning/server/review.fns'
import { formatArabicDateTime } from '#/lib/dates'
import { appErrorMessage } from '#/lib/errors'
import { AllCardsReview } from './AllCardsReview'
import { FlashcardStage, FsrsRatingBar } from './FlashcardStage'
import { InteractiveMindmap } from './InteractiveMindmap'
import { MemorizationDeck } from './MemorizationDeck'

type Mindmap = { title: string; rootTitle: string; nodes: MindmapNodeView[] } | null

export function ReviewPanel({
  unitId,
  mindmap,
  memorization,
  flashcards,
  counts,
}: {
  unitId: string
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
      <section className="space-y-4">
        <SectionTitle
          title="ثبّت معلوماتك"
          hint={`استرجع الإجابة قبل قلب البطاقة. عند بداية الجلسة: ${counts.due} مستحقة و${flashcards.filter((card) => card.isNew).length} جديدة في قائمة المراجعة.`}
        />
        <FlashcardDeck
          unitId={unitId}
          cards={flashcards}
          totalCards={counts.total}
          nextDueAt={counts.nextDueAt}
        />
      </section>
      {memorization.length ? (
        <details className="border-t-2 border-border">
          <summary className="py-4 font-semibold text-link">ملخّص الحفظ</summary>
          <MemorizationDeck items={memorization} />
        </details>
      ) : null}
      {mindmap ? (
        <details className="border-t-2 border-border">
          <summary className="py-4 font-semibold text-link">الخريطة الذهنية</summary>
          <InteractiveMindmap
            title={mindmap.title}
            rootTitle={mindmap.rootTitle}
            nodes={mindmap.nodes}
          />
        </details>
      ) : null}
    </div>
  )
}

function FlashcardDeck({
  unitId,
  cards,
  totalCards,
  nextDueAt,
}: {
  unitId: string
  cards: ReviewCard[]
  totalCards: number
  nextDueAt: string | null
}) {
  const review = useCardReview(cards)
  const [allCards, setAllCards] = useState<{ id: string; front: string; back: string }[] | null>(
    null,
  )
  const [loadingAllCards, setLoadingAllCards] = useState(false)
  const [allCardsError, setAllCardsError] = useState<string | null>(null)

  async function loadAllCards() {
    if (loadingAllCards) return
    setLoadingAllCards(true)
    setAllCardsError(null)
    try {
      const response = await getAllUnitFlashcardsFn({ data: { unitId } })
      if (!response.ok) {
        setAllCardsError(response.message)
      } else if (!response.data.accessible) {
        setAllCardsError('تعذّر تحميل بطاقات هذه الوحدة.')
      } else {
        setAllCards(response.data.cards)
      }
    } catch {
      setAllCardsError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setLoadingAllCards(false)
    }
  }

  if (allCards) {
    return <AllCardsReview cards={allCards} onExit={() => setAllCards(null)} />
  }

  if (!review.current) {
    return (
      <div className="space-y-4">
        <AllCardsButton loading={loadingAllCards} onClick={() => void loadAllCards()} />
        {allCardsError ? <Alert tone="danger">{allCardsError}</Alert> : null}
        <EmptyState
          action={
            <Link
              className="inline-flex min-h-12 items-center text-link underline"
              to="/units/$unitId"
              params={{ unitId }}
              search={{ tab: 'practice' }}
            >
              طبّق ما استرجعته ←
            </Link>
          }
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
      </div>
    )
  }

  return (
    <div className="space-y-4">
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
      <AllCardsButton loading={loadingAllCards} onClick={() => void loadAllCards()} />
      {allCardsError ? <Alert tone="danger">{allCardsError}</Alert> : null}
    </div>
  )
}

function AllCardsButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <Button type="button" tone="secondary" disabled={loading} onClick={onClick}>
      {loading ? 'جارٍ تحميل البطاقات…' : 'مراجعة جميع بطاقات الوحدة دون حد'}
    </Button>
  )
}
