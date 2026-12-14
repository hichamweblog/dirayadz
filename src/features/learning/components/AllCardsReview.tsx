import { useState } from 'react'
import { Button, EmptyState } from '#/components/ui/primitives'
import { FlashcardStage } from './FlashcardStage'

type ReviewFlashcard = { id: string; front: string; back: string; unitTitle?: string }

export function AllCardsReview({
  cards,
  onExit,
  badgeLabel = 'بطاقات الوحدة',
  emptyTitle = 'لا توجد بطاقات منشورة في هذه الوحدة',
  emptyDescription = 'لم تُنشر بطاقات مراجعة لهذه الوحدة بعد.',
  exitLabel = 'العودة إلى مراجعة اليوم',
}: {
  cards: ReviewFlashcard[]
  onExit: () => void
  badgeLabel?: string
  emptyTitle?: string
  emptyDescription?: string
  exitLabel?: string
}) {
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const card = cards[index]

  if (!card) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          <Button type="button" tone="ghost" onClick={onExit}>
            {exitLabel}
          </Button>
        }
      />
    )
  }

  function moveTo(nextIndex: number) {
    setIndex(nextIndex)
    setFlipped(false)
  }

  return (
    <div className="space-y-3">
      <Button type="button" tone="ghost" onClick={onExit}>
        {exitLabel}
      </Button>
      <FlashcardStage
        front={card.front}
        back={card.back}
        flipped={flipped}
        onToggleFlip={() => setFlipped((current) => !current)}
        badge={{ label: badgeLabel, tone: 'info' }}
        secondaryBadge={card.unitTitle ?? null}
        counterText={`${index + 1} من ${cards.length}`}
        footer={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              tone="ghost"
              disabled={index === 0}
              onClick={() => moveTo(index - 1)}
              className="flex-1"
            >
              البطاقة السابقة
            </Button>
            <Button
              type="button"
              tone="secondary"
              onClick={() => (index === cards.length - 1 ? onExit() : moveTo(index + 1))}
              className="flex-1"
            >
              {index === cards.length - 1 ? 'إنهاء المراجعة' : 'البطاقة التالية'}
            </Button>
          </div>
        }
      />
    </div>
  )
}
