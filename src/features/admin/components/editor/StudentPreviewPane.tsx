import { type LessonData, LessonReader } from '#/features/learning/components/LessonReader'
import { ReviewPanel } from '#/features/learning/components/ReviewPanel'
import type {
  MemorizationView,
  MindmapNodeView,
  UnitFlashcardView,
} from '#/features/learning/server/review.fns'

export function StudentPreviewPane({
  unitId,
  lesson,
  review,
  pillar,
  onPillarChange,
  viewport,
  onViewportChange,
}: {
  unitId: string
  lesson: LessonData
  review: {
    mindmap: { title: string; rootTitle: string; nodes: MindmapNodeView[] } | null
    memorization: MemorizationView[]
    unitFlashcards: UnitFlashcardView[]
  }
  pillar: 'understand' | 'memorize'
  onPillarChange: (next: 'understand' | 'memorize') => void
  viewport: 'mobile' | 'desktop'
  onViewportChange: (next: 'mobile' | 'desktop') => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-text bg-surface p-3.5">
        <div>
          <h2 className="text-[19px] font-extrabold text-primary">معاينة حية لتجربة الطالب</h2>
          <p className="text-[15px] text-muted">
            تشمل المسودات الحالية للتأكد من وضوح الشرح والملخص والخريطة قبل النشر.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <fieldset className="flex gap-1.5 border-0 p-0">
            <legend className="sr-only">الركن المعاين</legend>
            <button
              type="button"
              aria-pressed={pillar === 'understand'}
              onClick={() => onPillarChange('understand')}
              className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold ${
                pillar === 'understand'
                  ? 'border-text bg-secondary text-on-primary'
                  : 'border-border bg-surface text-text'
              }`}
            >
              معاينة 1. افهم
            </button>
            <button
              type="button"
              aria-pressed={pillar === 'memorize'}
              onClick={() => onPillarChange('memorize')}
              className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold ${
                pillar === 'memorize'
                  ? 'border-text bg-secondary text-on-primary'
                  : 'border-border bg-surface text-text'
              }`}
            >
              معاينة 2. احفظ
            </button>
          </fieldset>

          <fieldset className="flex gap-1.5 border-0 p-0">
            <legend className="sr-only">حجم شاشة المعاينة</legend>
            <button
              type="button"
              aria-pressed={viewport === 'mobile'}
              onClick={() => onViewportChange('mobile')}
              className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold ${
                viewport === 'mobile'
                  ? 'border-text bg-primary text-on-primary'
                  : 'border-border bg-surface text-text'
              }`}
            >
              هاتف (375px)
            </button>
            <button
              type="button"
              aria-pressed={viewport === 'desktop'}
              onClick={() => onViewportChange('desktop')}
              className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold ${
                viewport === 'desktop'
                  ? 'border-text bg-primary text-on-primary'
                  : 'border-border bg-surface text-text'
              }`}
            >
              حاسوب كامل
            </button>
          </fieldset>
        </div>
      </div>

      <div
        className={
          viewport === 'mobile'
            ? 'mx-auto w-full max-w-[390px] rounded-card border-4 border-text bg-canvas p-3 shadow-hard'
            : 'rounded-card border-2 border-text bg-canvas p-4'
        }
      >
        {pillar === 'understand' ? (
          <LessonReader
            data={lesson}
            completing={false}
            isPreview
            onCompleteReading={async () => undefined}
            onCompleteSection={async () => true}
            onTouchSection={() => undefined}
          />
        ) : (
          <ReviewPanel
            unitId={unitId}
            mindmap={review.mindmap}
            memorization={review.memorization}
            unitFlashcards={review.unitFlashcards}
          />
        )}
      </div>
    </div>
  )
}
