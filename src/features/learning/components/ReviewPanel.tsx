import { useState } from 'react'
import type { ContentTable } from '#/features/learning/server/lesson.fns'
import type {
  FlashcardView,
  MemorizationView,
  MindmapNodeView,
  UnitFlashcardView,
} from '#/features/learning/server/review.fns'
import { InteractiveMindmap } from './InteractiveMindmap'
import { LessonContentTableCard } from './lesson/LessonTablesSection'
import { MemorizationDeck } from './MemorizationDeck'
import { UnitFlashcardsBoard } from './UnitFlashcardsBoard'

type SubTab = 'summary' | 'mindmap' | 'flashcards'

export function ReviewPanel({
  unitId,
  mindmap,
  memorization,
  summaryTables = [],
  unitFlashcards,
  flashcards = [],
  resumeCardId,
  onCardFocus,
}: {
  unitId: string
  mindmap: { title: string; rootTitle: string; nodes: MindmapNodeView[] } | null
  memorization: MemorizationView[]
  summaryTables?: ContentTable[]
  unitFlashcards?: UnitFlashcardView[]
  flashcards?: FlashcardView[]
  resumeCardId?: string | null
  onCardFocus?: (cardId: string) => void
  counts?: {
    due: number
    fresh: number
    newBudget: number
    total: number
    nextDueAt: string | null
  }
}) {
  const allUnitCards: UnitFlashcardView[] = unitFlashcards ?? flashcards
  const [activeSubTab, setActiveSubTab] = useState<SubTab>(() => {
    if (memorization.length > 0 || summaryTables.length > 0) return 'summary'
    if ((mindmap?.nodes.length ?? 0) > 0) return 'mindmap'
    return 'flashcards'
  })

  const subTabs: Array<{ id: SubTab; label: string; badge: number }> = [
    { id: 'summary', label: 'ملخص الحفظ', badge: memorization.length + summaryTables.length },
    { id: 'mindmap', label: 'الخريطة الذهنية', badge: mindmap?.nodes.length ?? 0 },
    { id: 'flashcards', label: 'بطاقات المراجعة', badge: allUnitCards.length },
  ]

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <header className="space-y-3 rounded-card border-2 border-border bg-surface-soft p-4">
        <div>
          <h2 className="font-heading text-xl font-extrabold text-primary">
            2. احفظ — التثبيت والاسترجاع
          </h2>
          <p className="text-[15px] text-muted">
            اختر الأداة المناسبة لتثبيت العناصر المفاهيمية المقررة في هذه الوحدة:
          </p>
        </div>

        <div role="tablist" aria-label="تبويبات الحفظ داخل الوحدة" className="flex flex-wrap gap-2">
          {subTabs.map((tab) => {
            const selected = activeSubTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`memorize-tab-${tab.id}`}
                aria-controls={`memorize-panel-${tab.id}`}
                aria-selected={selected}
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex min-h-12 items-center gap-2 rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
                  selected
                    ? 'border-text bg-primary text-on-primary shadow-hard-sm'
                    : 'border-border bg-surface text-text hover:border-text hover:bg-surface-tint'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[14px] tabular ${
                    selected ? 'bg-surface/20 text-on-primary' : 'bg-surface-tint text-muted'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            )
          })}
        </div>
      </header>

      <div
        role="tabpanel"
        id={`memorize-panel-${activeSubTab}`}
        aria-labelledby={`memorize-tab-${activeSubTab}`}
      >
        {activeSubTab === 'summary' ? (
          <div className="space-y-4">
            {summaryTables.map((table) => (
              <LessonContentTableCard key={table.id} table={table} />
            ))}
            {memorization.length > 0 || summaryTables.length === 0 ? (
              <MemorizationDeck items={memorization} />
            ) : null}
          </div>
        ) : activeSubTab === 'mindmap' ? (
          <InteractiveMindmap
            title={mindmap?.title ?? 'الخريطة الذهنية'}
            rootTitle={mindmap?.rootTitle ?? 'العناصر المفاهيمية للوحدة'}
            nodes={mindmap?.nodes ?? []}
          />
        ) : (
          <UnitFlashcardsBoard
            unitId={unitId}
            cards={allUnitCards}
            resumeCardId={resumeCardId}
            onCardFocus={onCardFocus}
          />
        )}
      </div>
    </div>
  )
}
