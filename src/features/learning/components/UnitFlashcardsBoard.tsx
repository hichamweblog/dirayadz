import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, EmptyState } from '#/components/ui/primitives'
import type { UnitFlashcardView } from '#/features/learning/server/review.fns'
import { UnitSingleCardDeck } from './UnitSingleCardDeck'

export function UnitFlashcardsBoard({
  cards,
  unitId,
  resumeCardId,
  onCardFocus,
}: {
  cards: UnitFlashcardView[]
  unitId?: string
  resumeCardId?: string | null
  onCardFocus?: (cardId: string) => void
}) {
  const [displayMode, setDisplayMode] = useState<'single' | 'grid'>(unitId ? 'single' : 'grid')
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (typeof document === 'undefined' || displayMode !== 'single' || !unitId) return
    document.body.dataset.studyFocus = 'true'
    return () => {
      delete document.body.dataset.studyFocus
    }
  }, [displayMode, unitId])

  if (cards.length === 0) {
    return (
      <EmptyState
        title="لا توجد بطاقات فلاش كاردز منشورة لهذه الوحدة بعد"
        description="ستظهر جميع بطاقات المراجعة الخاصة بهذه الوحدة هنا فور نشرها."
      />
    )
  }

  const allShown = cards.every((card) => Boolean(revealedIds[card.id]))

  function toggleCard(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function setAll(open: boolean) {
    const next: Record<string, boolean> = {}
    if (open) {
      for (const card of cards) next[card.id] = true
    }
    setRevealedIds(next)
  }

  return (
    <div className="@container space-y-4">
      {unitId && displayMode === 'single' ? (
        <Link
          className="study-focus-exit"
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'overview' }}
        >
          ← خروج إلى نظرة الوحدة
        </Link>
      ) : null}
      <div className="unit-flashcards-toolbar flex flex-wrap items-center justify-between gap-2 rounded-card border-2 border-border bg-surface-soft px-4 py-3">
        <div className="space-y-0.5">
          <p className="font-heading text-base font-extrabold text-text">
            {displayMode === 'single'
              ? `بطاقات الحفظ التفاعلية (FSRS) — ${cards.length} بطاقة`
              : `كل بطاقات هذه الوحدة (${cards.length} بطاقة)`}
          </p>
          <p className="text-[15px] text-muted">
            {displayMode === 'single'
              ? 'اقلب البطاقة ثم قيّم تذكّرك ليضبط النظام موعد مراجعتك القادم تلقائياً.'
              : 'عرض شامل لجميع بطاقات الوحدة دفعة واحدة للمسح السريع.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unitId ? (
            <Button
              size="sm"
              tone={displayMode === 'single' ? 'secondary' : 'primary'}
              onClick={() => setDisplayMode(displayMode === 'single' ? 'grid' : 'single')}
            >
              {displayMode === 'single'
                ? `عرض كل البطاقات (${cards.length})`
                : 'العودة للدراسة بطاقة ببطاقة'}
            </Button>
          ) : null}
          {displayMode === 'grid' ? (
            <Button size="sm" tone="ghost" onClick={() => setAll(!allShown)}>
              {allShown ? 'إخفاء كل الإجابات' : 'كشف كل الإجابات'}
            </Button>
          ) : null}
        </div>
      </div>

      {displayMode === 'single' && unitId ? (
        <UnitSingleCardDeck
          unitId={unitId}
          cards={cards}
          resumeCardId={resumeCardId}
          onCardFocus={onCardFocus}
        />
      ) : (
        <div className="grid gap-3 @2xl:grid-cols-2">
          {cards.map((card, index) => {
            const open = Boolean(revealedIds[card.id])
            return (
              <Card key={card.id} className="flex flex-col justify-between gap-3 border-border">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="neutral">بطاقة {index + 1}</Badge>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleCard(card.id)}
                      className="min-h-11 rounded-control border-2 border-text bg-surface px-3 text-[15px] font-bold text-primary hover:bg-surface-soft"
                    >
                      {open ? 'إخفاء الجواب' : 'اكشف الجواب'}
                    </button>
                  </div>
                  <p className="font-heading text-lg font-bold leading-8 text-text">{card.front}</p>
                </div>

                {open ? (
                  <div className="rounded-control border-2 border-success bg-success-soft/60 p-3 text-[16px] leading-8 text-text whitespace-pre-line">
                    {card.back}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleCard(card.id)}
                    className="min-h-12 w-full rounded-control border-2 border-dashed border-border bg-surface-tint px-3 py-2 text-start text-[15px] font-semibold text-muted hover:border-text hover:text-text"
                  >
                    تذكّر الإجابة ثم اضغط للتحقق...
                  </button>
                )}
              </Card>
            )
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border-2 border-border-soft bg-surface px-4 py-3 text-[15px]">
        <span className="text-muted">
          للمراجعة المجدولة يومياً عبر كل الوحدات وفق خوارزمية FSRS:
        </span>
        <Link to="/review" className="font-bold text-link underline">
          الانتقال إلى المراجعة العامة ←
        </Link>
      </div>
    </div>
  )
}
