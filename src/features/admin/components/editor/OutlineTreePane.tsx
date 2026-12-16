import { useState } from 'react'
import { Badge, Button } from '#/components/ui/primitives'
import type {
  AuthoringElementInput,
  AuthoringStageInput,
  ValidationIssue,
} from '#/features/admin/logic/authoring-validation'
import {
  ELEMENT_TYPE_META,
  type LessonElementType,
  PEDAGOGICAL_FOCUS_LABELS,
  type PedagogicalFocus,
} from '#/features/learning/logic/curriculum-model'

export function OutlineTreePane({
  stages,
  elements,
  selectedStageId,
  selectedElementId,
  editingStageId,
  isLegacyDerived,
  schemaExtended,
  busy,
  errors,
  onSelectStageConfig,
  onSelectElement,
  onMoveStage,
  onMoveElement,
  onAddStage,
  onOpenLibrary,
  onInitScaffold,
}: {
  stages: AuthoringStageInput[]
  elements: AuthoringElementInput[]
  selectedStageId: string | null
  selectedElementId: string | null
  editingStageId: string | null
  isLegacyDerived: boolean
  schemaExtended: boolean
  busy: boolean
  errors: ValidationIssue[]
  onSelectStageConfig: (stageId: string) => void
  onSelectElement: (elementId: string, stageId: string) => void
  onMoveStage: (stageId: string, direction: 'up' | 'down' | number) => void
  onMoveElement: (elementId: string, direction: 'up' | 'down' | number) => void
  onAddStage: () => void
  onOpenLibrary: (stageId: string) => void
  onInitScaffold: () => void
}) {
  const [dragElementId, setDragElementId] = useState<string | null>(null)
  const errorEntityIds = new Set(errors.map((e) => e.entityId))

  return (
    <aside
      aria-label="شجرة بنية الدرس والمراحل"
      className="flex min-w-0 flex-col gap-3 rounded-card border-2 border-text bg-surface p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-2">
        <h2 className="text-[18px] font-extrabold text-primary">هيكل المراحل والعناصر</h2>
        <div className="flex gap-1.5">
          {schemaExtended ? (
            <Button tone="ghost" disabled={busy} onClick={onAddStage} className="px-3 text-[15px]">
              + مرحلة
            </Button>
          ) : null}
          <Button
            tone="secondary"
            disabled={busy}
            onClick={() => onOpenLibrary(selectedStageId ?? stages[0]?.id ?? '')}
            className="px-3 text-[15px]"
          >
            + عنصر
          </Button>
        </div>
      </div>

      {isLegacyDerived ? (
        <div className="space-y-2 rounded-control border-2 border-warning bg-warning-soft p-3 text-[16px] leading-6 text-text">
          <p className="font-bold">تنظيم تلقائي من البنية القديمة</p>
          <p>تظهر المراحل الآن تلقائيًا دون حذف البيانات القديمة.</p>
          {schemaExtended ? (
            <Button
              tone="secondary"
              disabled={busy}
              onClick={onInitScaffold}
              className="w-full text-[15px]"
            >
              اعتماد هيكل المراحل في القاعدة
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2.5">
        {stages.map((stage, sIdx) => {
          const stageElements = elements.filter((el) => el.stageId === stage.id)
          const stagePersisted = !stage.id.includes('-LEGACY-') && stage.id !== 'NEW-STAGE-DRAFT'
          const stageActive = editingStageId === stage.id

          return (
            <div
              key={stage.id}
              className="rounded-control border-2 border-border bg-surface-soft/35 p-2"
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onSelectStageConfig(stage.id)}
                  className={`min-h-12 flex-1 rounded-control px-2.5 py-2 text-start text-[16px] font-bold transition ${
                    stageActive ? 'bg-primary text-on-primary' : 'text-text hover:bg-surface-soft'
                  }`}
                >
                  {sIdx + 1}. {stage.title}
                </button>
                {stagePersisted ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={busy || sIdx === 0}
                      onClick={() => onMoveStage(stage.id, 'up')}
                      aria-label={`تحريك مرحلة ${stage.title} لأعلى`}
                      className="min-h-12 min-w-12 rounded-control border border-border bg-surface text-[16px] font-bold disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={busy || sIdx === stages.length - 1}
                      onClick={() => onMoveStage(stage.id, 'down')}
                      aria-label={`تحريك مرحلة ${stage.title} لأسفل`}
                      className="min-h-12 min-w-12 rounded-control border border-border bg-surface text-[16px] font-bold disabled:opacity-40"
                    >
                      ↓
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="mt-2 space-y-1.5 ps-2">
                {stageElements.map((el, eIdx) => {
                  const selected = selectedElementId === el.id
                  const desc =
                    ELEMENT_TYPE_META[(el.elementType as LessonElementType) ?? 'explanation']
                  const focusLabel =
                    PEDAGOGICAL_FOCUS_LABELS[
                      (el.pedagogicalFocus as PedagogicalFocus) ?? 'understand'
                    ]
                  const isPersisted =
                    !el.id.endsWith('-CTX') &&
                    !el.id.endsWith('-STARTER') &&
                    el.id !== 'NEW-ELEMENT-DRAFT'

                  return (
                    <div
                      key={el.id}
                      className={`space-y-1.5 rounded-control border-2 p-2 transition ${
                        selected
                          ? 'border-text bg-surface shadow-hard-sm'
                          : 'border-transparent bg-surface/80 hover:border-border'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {isPersisted ? (
                          <button
                            type="button"
                            draggable
                            onDragStart={() => setDragElementId(el.id)}
                            onDragEnd={() => setDragElementId(null)}
                            aria-label={`سحب لترتيب: ${el.title ?? desc.labelAr}`}
                            style={{
                              touchAction: 'none',
                              WebkitUserSelect: 'none',
                              userSelect: 'none',
                            }}
                            className="min-h-12 min-w-12 cursor-grab rounded border border-border-soft bg-surface-tint px-1.5 text-[16px] font-bold text-muted active:cursor-grabbing"
                          >
                            ⋮⋮
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onDragOver={(e) => {
                            if (dragElementId && isPersisted) e.preventDefault()
                          }}
                          onDrop={(e) => {
                            e.preventDefault()
                            if (dragElementId && dragElementId !== el.id && isPersisted) {
                              onMoveElement(dragElementId, eIdx)
                            }
                            setDragElementId(null)
                          }}
                          onClick={() => onSelectElement(el.id, stage.id)}
                          className="min-h-12 min-w-0 flex-1 text-start"
                        >
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="truncate text-[16px] font-bold text-text">
                              {el.title || desc.labelAr}
                            </span>
                            {errorEntityIds.has(el.id) ? <Badge tone="danger">!</Badge> : null}
                          </div>
                          <div className="text-[15px] font-medium text-muted">
                            {desc.labelAr} · {focusLabel}
                          </div>
                        </button>
                      </div>

                      {selected && isPersisted && stageElements.length > 1 ? (
                        <div className="flex justify-end gap-1 border-t border-border-soft pt-1.5">
                          <button
                            type="button"
                            disabled={busy || eIdx === 0}
                            onClick={() => onMoveElement(el.id, 'up')}
                            aria-label={`رفع ${el.title ?? desc.labelAr}`}
                            className="min-h-12 min-w-12 rounded-control border border-border-soft bg-surface px-2.5 text-[15px] font-bold disabled:opacity-35"
                          >
                            ▲ رفع
                          </button>
                          <button
                            type="button"
                            disabled={busy || eIdx === stageElements.length - 1}
                            onClick={() => onMoveElement(el.id, 'down')}
                            aria-label={`خفض ${el.title ?? desc.labelAr}`}
                            className="min-h-12 min-w-12 rounded-control border border-border-soft bg-surface px-2.5 text-[15px] font-bold disabled:opacity-35"
                          >
                            ▼ خفض
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )
                })}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onOpenLibrary(stage.id)}
                  className="min-h-12 w-full rounded-control border-2 border-dashed border-border bg-surface/50 px-3 text-[15px] font-bold text-primary hover:bg-surface-soft"
                >
                  + إضافة عنصر في «{stage.title}»
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
