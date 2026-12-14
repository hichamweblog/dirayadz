import { type ReactNode, useEffect } from 'react'
import { Badge, Card } from '#/components/ui/primitives'
import type { ReviewRating } from '#/lib/fsrs/engine'
import { RATING_LABELS } from '#/lib/fsrs/labels'
import { BookSegments, InlineFormattedText } from './lesson/BookSegments'

const RATING_STYLES: Record<ReviewRating, { box: string; icon: string }> = {
  again: { box: 'border-danger/55 bg-danger-soft/45 hover:bg-danger-soft text-danger', icon: '↺' },
  hard: {
    box: 'border-[#c98a00]/55 bg-warning-soft/50 hover:bg-warning-soft text-warning',
    icon: '⚡',
  },
  good: {
    box: 'border-primary/50 bg-surface-soft/75 hover:bg-surface-soft text-primary',
    icon: '✓',
  },
  easy: {
    box: 'border-success/55 bg-success-soft/50 hover:bg-success-soft text-success',
    icon: '★',
  },
}

export function FsrsRatingBar({
  disabled,
  onRate,
}: {
  disabled?: boolean
  onRate: (rating: ReviewRating) => void
}) {
  return (
    <div className="space-y-2.5 pt-1">
      <p className="text-[15px] font-medium text-muted">
        كيف كان استرجاعك؟ الجدولة تُحسب تلقائياً على الخادم.
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {RATING_LABELS.map((rating) => {
          const style = RATING_STYLES[rating.value]
          return (
            <button
              key={rating.value}
              type="button"
              disabled={disabled}
              onClick={() => onRate(rating.value)}
              className={`flex min-h-[58px] flex-col items-center justify-center rounded-[10px] border-2 px-2.5 py-2 text-center transition disabled:opacity-60 ${style.box}`}
            >
              <span className="flex items-center gap-1.5 text-[16px] font-extrabold">
                <span aria-hidden="true">{style.icon}</span>
                <span>{rating.label}</span>
              </span>
              <span className="text-[13px] font-medium text-muted">{rating.hint}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function FlashcardStage({
  front,
  back,
  hint,
  flipped,
  onToggleFlip,
  badge,
  secondaryBadge,
  counterText,
  enableSpaceShortcut = true,
  footer,
}: {
  front: string
  back: string
  hint?: string | null
  flipped: boolean
  onToggleFlip: () => void
  badge?: { label: string; tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
  secondaryBadge?: string | null
  counterText?: string
  enableSpaceShortcut?: boolean
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!enableSpaceShortcut) return
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        onToggleFlip()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enableSpaceShortcut, onToggleFlip])

  const backIsStructured = back.includes('\n') || back.includes('●') || back.includes('▪')

  return (
    <Card className="space-y-4 border-2 border-primary/15 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {badge ? <Badge tone={badge.tone ?? 'info'}>{badge.label}</Badge> : null}
          {secondaryBadge ? <Badge>{secondaryBadge}</Badge> : null}
        </div>
        {counterText ? (
          <span className="text-[15px] font-semibold text-muted tabular">{counterText}</span>
        ) : null}
      </div>

      <div className="flashcard-scene">
        <button
          type="button"
          onClick={onToggleFlip}
          aria-pressed={flipped}
          aria-label={flipped ? 'انقر للرجوع إلى السؤال' : 'انقر لقلب البطاقة وإظهار الإجابة'}
          className={`flashcard-3d rounded-[16px] text-center focus-visible:outline-3 focus-visible:outline-secondary ${
            flipped ? 'flashcard-3d--flipped' : ''
          }`}
        >
          <div className="flashcard-face flashcard-face--front">
            <span className="mb-3 rounded-full bg-primary/10 px-3 py-0.5 text-[14px] font-extrabold text-primary">
              سؤال للمراجعة
            </span>
            <p className="max-w-[600px] font-heading text-[21px] leading-[1.7] font-extrabold text-text sm:text-[24px]">
              <InlineFormattedText text={front} />
            </p>
            {hint ? (
              <span className="mt-3 rounded-[8px] border border-border bg-canvas/80 px-3 py-1 text-[14px] font-semibold text-secondary">
                تلميح: {hint}
              </span>
            ) : null}
            <span aria-hidden="true" className="mt-4 text-[14px] font-bold text-muted">
              انقر على البطاقة لكشف الإجابة ↻
            </span>
          </div>

          <div className="flashcard-face flashcard-face--back">
            <span className="mb-3 rounded-full bg-secondary/12 px-3 py-0.5 text-[14px] font-extrabold text-secondary">
              الإجابة النموذجية
            </span>
            <div className="max-h-[260px] w-full max-w-[620px] overflow-y-auto px-1 text-center">
              {backIsStructured ? (
                <div className="text-start">
                  <BookSegments body={back} />
                </div>
              ) : (
                <p className="text-[20px] leading-[1.8] font-bold text-text sm:text-[22px]">
                  <InlineFormattedText text={back} />
                </p>
              )}
            </div>
            <span aria-hidden="true" className="mt-4 text-[14px] font-bold text-muted">
              انقر على البطاقة للعودة إلى السؤال ↺
            </span>
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleFlip}
        aria-expanded={flipped}
        className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-secondary px-5 text-[17px] font-semibold text-white transition hover:opacity-95"
      >
        {flipped ? 'العودة إلى وجه السؤال' : 'أظهر الإجابة'}
      </button>

      {footer}

      {enableSpaceShortcut ? (
        <p className="text-center text-[13px] text-muted">
          يمكنك الضغط على البطاقة أو زر{' '}
          <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[12px]">
            Space
          </kbd>{' '}
          لقلبها
        </p>
      ) : null}
    </Card>
  )
}
