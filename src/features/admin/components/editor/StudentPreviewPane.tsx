import type { PreviewPillar } from '#/features/admin/hooks/useAuthoringStudio'
import { type LessonData, LessonReader } from '#/features/learning/components/LessonReader'
import { ReviewPanel } from '#/features/learning/components/ReviewPanel'
import type {
  MemorizationView,
  MindmapNodeView,
  UnitFlashcardView,
} from '#/features/learning/server/review.fns'
import {
  AdminExamPreview,
  type AdminExamPreviewItem,
  AdminPracticePreview,
  type AdminPracticePreviewItem,
} from './AdminPillarPreviewCards'

const PREVIEW_PILLARS: ReadonlyArray<{ id: PreviewPillar; label: string }> = [
  { id: 'understand', label: 'معاينة 1. افهم' },
  { id: 'memorize', label: 'معاينة 2. احفظ' },
  { id: 'practice', label: 'معاينة 3. تدرب' },
  { id: 'exam', label: 'معاينة 4. أجب بمنهجية' },
]

export function StudentPreviewPane({
  unitId,
  lesson,
  review,
  practicePreview = [],
  examPreview = [],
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
  practicePreview?: AdminPracticePreviewItem[]
  examPreview?: AdminExamPreviewItem[]
  pillar: PreviewPillar
  onPillarChange: (next: PreviewPillar) => void
  viewport: 'mobile' | 'desktop'
  onViewportChange: (next: 'mobile' | 'desktop') => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-text bg-surface p-3.5">
        <div>
          <h2 className="text-[19px] font-extrabold text-primary">معاينة حية لتجربة الطالب</h2>
          <p className="text-[15px] text-muted">
            معاينة الأركان الأربعة كما يراها الطالب (بما فيها المسودات قبل النشر).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <fieldset className="flex flex-wrap gap-1.5 border-0 p-0">
            <legend className="sr-only">الركن المعاين</legend>
            {PREVIEW_PILLARS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={pillar === item.id}
                onClick={() => onPillarChange(item.id)}
                className={`min-h-11 rounded-control border-2 px-3 text-[15px] font-bold ${
                  pillar === item.id
                    ? 'border-text bg-secondary text-on-primary'
                    : 'border-border bg-surface text-text'
                }`}
              >
                {item.label}
              </button>
            ))}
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
            ? '@container mx-auto w-full min-w-0 max-w-[390px] rounded-card border-4 border-text bg-canvas p-3 shadow-hard'
            : '@container min-w-0 rounded-card border-2 border-text bg-canvas p-4'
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
        ) : pillar === 'memorize' ? (
          <ReviewPanel
            unitId={unitId}
            mindmap={review.mindmap}
            memorization={review.memorization}
            unitFlashcards={review.unitFlashcards}
          />
        ) : pillar === 'practice' ? (
          <AdminPracticePreview items={practicePreview} />
        ) : (
          <AdminExamPreview items={examPreview} />
        )}
      </div>
    </div>
  )
}
