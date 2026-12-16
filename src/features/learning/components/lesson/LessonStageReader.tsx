import { useState } from 'react'
import { Badge, Button, Card, EmptyState } from '#/components/ui/primitives'
import { UNIT_ARCHETYPE_META } from '#/features/learning/logic/curriculum-model'
import type { StructuredLessonView } from '#/features/learning/logic/legacy-adapter'
import { StageElementCard } from './StageElementCard'

export function LessonStageReader({
  lesson,
  isPreview = false,
  onStageVisit,
  onFinishLesson,
  finishing = false,
}: {
  lesson: StructuredLessonView
  isPreview?: boolean
  onStageVisit?: (stageId: string) => void
  onFinishLesson?: () => Promise<void>
  finishing?: boolean
}) {
  const [stageIndex, setStageIndex] = useState(0)
  const [sectionFilter, setSectionFilter] = useState<string>('all')

  const stages = lesson.stages
  if (stages.length === 0) {
    return (
      <EmptyState
        title="لا توجد مراحل مفعّلة في هذا الدرس"
        description={
          isPreview
            ? 'أضف مرحلة تعلم أو عنصرًا من شجرة البناء لمعاينة رحلة الطالب.'
            : 'لم تُنشر مراحل هذا الدرس بعد.'
        }
      />
    )
  }

  const safeIndex = Math.min(stageIndex, stages.length - 1)
  const activeStage = stages[safeIndex]
  const archetypeMeta = UNIT_ARCHETYPE_META[lesson.archetype]

  const filteredElements =
    sectionFilter === 'all'
      ? activeStage.elements
      : activeStage.elements.filter((el) => el.sectionId === sectionFilter || el.sectionId === null)

  function selectStage(index: number) {
    setStageIndex(index)
    const target = stages[index]
    if (target) onStageVisit?.(target.id)
  }

  return (
    <div className="mx-auto max-w-reader space-y-5 lg:max-w-[920px]">
      <Card className="space-y-3 bg-surface-soft/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">{archetypeMeta.labelAr}</Badge>
              {isPreview ? <Badge tone="warning">معاينة حية لتجربة الطالب</Badge> : null}
            </div>
            <h2 className="text-[22px] font-extrabold text-text">{lesson.titleAr}</h2>
          </div>
          <span className="text-[16px] font-bold text-primary tabular">
            المرحلة {safeIndex + 1} من {stages.length}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="مراحل تعلم الدرس"
          className="flex gap-2 overflow-x-auto pb-1 pt-1"
        >
          {stages.map((stage, idx) => {
            const selected = idx === safeIndex
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                id={`stage-tab-${stage.id}`}
                aria-selected={selected}
                onClick={() => selectStage(idx)}
                className={`relative min-h-12 shrink-0 whitespace-nowrap rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
                  selected
                    ? 'border-text bg-primary text-on-primary shadow-hard-sm'
                    : 'border-border bg-surface text-text hover:bg-surface-soft'
                }`}
              >
                {idx + 1}. {stage.title}
                {selected ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 border-b-[3px] border-accent-yellow"
                  />
                ) : null}
              </button>
            )
          })}
        </div>
      </Card>

      <div role="tabpanel" aria-labelledby={`stage-tab-${activeStage.id}`} className="space-y-4">
        <Card className="border-2 border-text bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[21px] font-extrabold text-primary">{activeStage.title}</h3>
              {activeStage.goal ? (
                <p className="mt-1 text-[16px] font-medium text-muted">{activeStage.goal}</p>
              ) : null}
            </div>
            {lesson.sections.length > 1 ? (
              <label className="flex min-h-12 items-center gap-2 text-[16px] font-semibold">
                <span>المحور:</span>
                <select
                  value={sectionFilter}
                  onChange={(event) => setSectionFilter(event.target.value)}
                  className="min-h-11 rounded-control border-2 border-text bg-surface px-3 text-[16px] text-text"
                >
                  <option value="all">كل المحاور</option>
                  {lesson.sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </Card>

        {filteredElements.length === 0 ? (
          <EmptyState
            title="لا توجد عناصر ضمن هذا التصفية"
            description="اختر «كل المحاور» أو أضف عناصر لهذه المرحلة."
          />
        ) : (
          <div className="space-y-4">
            {filteredElements.map((element) => (
              <StageElementCard key={element.id} element={element} showDraftBadge={isPreview} />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-border pt-4">
          <Button
            tone="ghost"
            disabled={safeIndex === 0}
            onClick={() => selectStage(safeIndex - 1)}
          >
            المرحلة السابقة
          </Button>
          {safeIndex < stages.length - 1 ? (
            <Button onClick={() => selectStage(safeIndex + 1)}>
              الانتقال إلى: {stages[safeIndex + 1].title}
            </Button>
          ) : onFinishLesson ? (
            <Button disabled={finishing} onClick={() => void onFinishLesson()}>
              {finishing ? 'جارٍ التسجيل...' : 'إتمام قراءة مراحل الدرس'}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
