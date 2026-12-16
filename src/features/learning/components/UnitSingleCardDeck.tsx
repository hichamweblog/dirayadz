import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card } from '#/components/ui/primitives'
import { reviewFlashcardFn, type UnitFlashcardView } from '#/features/learning/server/review.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import type { ReviewRating } from '#/lib/fsrs/engine'
import { FlashcardStage, FsrsRatingBar } from './FlashcardStage'
import { ThumbZoneBar } from './ThumbZoneBar'

function storageKey(unitId: string): string {
  return `diraya:unit-card:${unitId}`
}

function resolveInitialCardIndex(
  cards: readonly UnitFlashcardView[],
  unitId: string,
  resumeCardId?: string | null,
): number {
  if (cards.length === 0) return 0
  if (typeof window !== 'undefined') {
    try {
      const localId = window.localStorage.getItem(storageKey(unitId))
      if (localId) {
        const idx = cards.findIndex((c) => c.id === localId)
        if (idx >= 0) return idx
      }
    } catch {
      // ignore storage availability errors
    }
  }
  if (resumeCardId) {
    const idx = cards.findIndex((c) => c.id === resumeCardId)
    if (idx >= 0) return idx
  }
  return 0
}

/**
 * دراسة بطاقات الوحدة بطاقة ببطاقة على شاشة كاملة مع التقييم بالتكرار المتباعد (FSRS)
 * وحفظ موضع آخر بطاقة لإكمال الحفظ من حيث توقف المتعلّم.
 */
export function UnitSingleCardDeck({
  unitId,
  cards,
  resumeCardId,
  onCardFocus,
}: {
  unitId: string
  cards: UnitFlashcardView[]
  resumeCardId?: string | null
  onCardFocus?: (cardId: string) => void
}) {
  const [index, setIndex] = useState(() => resolveInitialCardIndex(cards, unitId, resumeCardId))
  const [flipped, setFlipped] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [doneSession, setDoneSession] = useState(false)
  const [ratedCount, setRatedCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const eventIds = useRef(new Map<string, string>())

  const safeIndex = Math.min(index, Math.max(cards.length - 1, 0))
  const current = cards[safeIndex] ?? null

  useEffect(() => {
    if (!current) return
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey(unitId), current.id)
      } catch {
        // ignore storage availability errors
      }
    }
    onCardFocus?.(current.id)
  }, [current, onCardFocus, unitId])

  if (!current) return null

  function getEventId(cardId: string): string {
    const existing = eventIds.current.get(cardId)
    if (existing) return existing
    const next = crypto.randomUUID()
    eventIds.current.set(cardId, next)
    return next
  }

  function goTo(nextIdx: number) {
    setDoneSession(false)
    setIndex(Math.max(0, Math.min(cards.length - 1, nextIdx)))
    setFlipped(false)
    setError(null)
  }

  async function handleRate(rating: ReviewRating) {
    if (!current || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await reviewFlashcardFn({
        data: {
          cardId: current.id,
          rating,
          reviewEventId: getEventId(current.id),
        },
      })
      if (!res.ok) {
        if (res.code === 'NEW_CARD_LIMIT_REACHED') {
          setError(
            `${appErrorMessage(res.code)} يمكنك إكمال تصفح باقي البطاقات بحرية عبر «البطاقة التالية».`,
          )
        } else {
          setError(appErrorMessage(res.code as AppErrorCode))
        }
        return
      }
      eventIds.current.delete(current.id)
      setRatedCount((c) => c + 1)
      if (safeIndex >= cards.length - 1) {
        setDoneSession(true)
        setFlipped(false)
      } else {
        setIndex(safeIndex + 1)
        setFlipped(false)
      }
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setSubmitting(false)
    }
  }

  if (doneSession) {
    return (
      <Card className="mx-auto max-w-[680px] space-y-4 border-2 border-success bg-success-soft/40 p-6 text-center">
        <Badge tone="success">إنجاز بطاقات الوحدة</Badge>
        <h3 className="font-heading text-2xl font-extrabold text-text">
          أكملت مراجعة بطاقات هذه الوحدة ({ratedCount} بطاقة مقيّمة)
        </h3>
        <p className="text-[16px] leading-7 text-muted">
          ثُبّتت البطاقات في جدول التكرار المتباعد (FSRS). اختبر حفظك الآن في التمرين التفاعلي!
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/units/$unitId"
            params={{ unitId }}
            search={{ tab: 'practice' }}
            className="inline-flex min-h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-6 text-[17px] font-bold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
          >
            جاهز للاختبار ← انتقل إلى تدرب
          </Link>
          <Button type="button" tone="ghost" onClick={() => goTo(0)}>
            أعد تصفح البطاقات من البداية
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="warning">{error}</Alert> : null}

      <FlashcardStage
        front={current.front}
        back={current.back}
        flipped={flipped}
        onToggleFlip={() => setFlipped((prev) => !prev)}
        badge={{ label: `بطاقة رقم ${safeIndex + 1} من ${cards.length}`, tone: 'info' }}
        secondaryBadge={ratedCount > 0 ? `تم تقييم ${ratedCount}` : null}
        footer={
          <ThumbZoneBar className="space-y-3 pt-2">
            {flipped ? (
              <FsrsRatingBar disabled={submitting} onRate={(r) => void handleRate(r)} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                tone="ghost"
                disabled={safeIndex === 0 || submitting}
                onClick={() => goTo(safeIndex - 1)}
              >
                البطاقة السابقة
              </Button>
              <Link
                to="/units/$unitId"
                params={{ unitId }}
                search={{ tab: 'practice' }}
                className="inline-flex min-h-11 items-center rounded-control border-2 border-text bg-surface-soft px-3.5 text-[15px] font-bold text-primary transition hover:bg-surface"
              >
                جاهز للاختبار ← انتقل إلى تدرب
              </Link>
              <Button
                type="button"
                size="sm"
                tone="secondary"
                disabled={submitting}
                onClick={() =>
                  safeIndex >= cards.length - 1 ? setDoneSession(true) : goTo(safeIndex + 1)
                }
              >
                {safeIndex >= cards.length - 1 ? 'إنهاء البطاقات' : 'البطاقة التالية ←'}
              </Button>
            </div>
          </ThumbZoneBar>
        }
      />
    </div>
  )
}
