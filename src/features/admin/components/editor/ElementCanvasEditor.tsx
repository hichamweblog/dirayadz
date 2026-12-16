import { Button, Card, EmptyState, Field, inputClass } from '#/components/ui/primitives'
import type { CmsRow } from '#/features/admin/components/cms/form-state'
import type { useEditorDrafts } from '#/features/admin/hooks/use-editor-drafts'
import type {
  AuthoringElementInput,
  AuthoringStageInput,
} from '#/features/admin/logic/authoring-validation'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  ELEMENT_TYPE_META,
  LESSON_ELEMENT_TYPES,
  LESSON_STAGE_TYPES,
  type LessonElementType,
  type LessonStageType,
  STAGE_DISPLAY_MODES,
  STAGE_TYPE_META,
  type StageDisplayMode,
} from '#/features/learning/logic/curriculum-model'
import { TypedElementFields } from './TypedElementFields'

export function ElementCanvasEditor({
  selectedElement,
  editingStage,
  stages,
  sections,
  texts,
  flashcards,
  practiceItems,
  examQuestions,
  drafts,
  busy,
  schemaExtended,
  onSaveEntity,
  onDeleteEntity,
  onClearSelection,
}: {
  selectedElement: AuthoringElementInput | null
  editingStage: AuthoringStageInput | null
  stages: AuthoringStageInput[]
  sections: Array<{ id: string; title: string }>
  texts: CmsRow[]
  flashcards: CmsRow[]
  practiceItems: CmsRow[]
  examQuestions: CmsRow[]
  drafts: ReturnType<typeof useEditorDrafts>
  busy: boolean
  schemaExtended: boolean
  onSaveEntity: (
    entity: CmsEntity,
    id: string | null,
    values: Record<string, unknown>,
  ) => Promise<string | null>
  onDeleteEntity: (entity: CmsEntity, id: string) => Promise<boolean>
  onClearSelection: () => void
}) {
  if (editingStage) {
    const isNew = editingStage.id === 'NEW-STAGE-DRAFT'
    const draftKey = `lesson_stage:${isNew ? 'new' : editingStage.id}`
    const patchStage = (patch: Partial<AuthoringStageInput>) =>
      drafts.write(draftKey, { ...editingStage, ...patch })

    return (
      <Card className="mx-auto max-w-[720px] space-y-4">
        <h2 className="text-[20px] font-extrabold text-primary">
          {isNew ? 'إضافة مرحلة تعلم جديدة' : `تخصيص المرحلة: ${editingStage.title}`}
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="نوع المرحلة">
            <select
              className={inputClass}
              value={editingStage.stageType}
              onChange={(e) => {
                const st = e.target.value as LessonStageType
                patchStage({
                  stageType: st,
                  title: editingStage.title || STAGE_TYPE_META[st].titleAr,
                })
              }}
            >
              {LESSON_STAGE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {STAGE_TYPE_META[type].titleAr}
                </option>
              ))}
            </select>
          </Field>
          <Field label="نمط العرض للطالب">
            <select
              className={inputClass}
              value={editingStage.displayMode}
              onChange={(e) => patchStage({ displayMode: e.target.value as StageDisplayMode })}
            >
              {STAGE_DISPLAY_MODES.map((m) => (
                <option key={m} value={m}>
                  {m === 'guided_cards'
                    ? 'بطاقات متدرجة'
                    : m === 'accordion'
                      ? 'محاور مطوية'
                      : m === 'compact_checklist'
                        ? 'قائمة تثبيت مركزة'
                        : 'تركيز تفاعلي'}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="عنوان المرحلة الظاهر للتلميذ">
          <input
            className={inputClass}
            value={editingStage.title}
            onChange={(e) => patchStage({ title: e.target.value })}
          />
        </Field>
        <Field label="الهدف التربوي من المرحلة">
          <textarea
            className={`${inputClass} min-h-20`}
            value={editingStage.goal}
            onChange={(e) => patchStage({ goal: e.target.value })}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !schemaExtended}
            onClick={() =>
              void onSaveEntity('lesson_stage', isNew ? null : editingStage.id, {
                sectionId: editingStage.sectionId,
                stageType: editingStage.stageType,
                title: editingStage.title,
                goal: editingStage.goal,
                displayMode: editingStage.displayMode,
                position: editingStage.position,
                isEnabled: editingStage.isEnabled,
                status: editingStage.status,
              }).then((id) => {
                if (id) onClearSelection()
              })
            }
          >
            حفظ المرحلة
          </Button>
          {!isNew && !editingStage.id.includes('-LEGACY-') ? (
            <Button
              tone="danger"
              disabled={busy}
              onClick={() => void onDeleteEntity('lesson_stage', editingStage.id)}
            >
              حذف المرحلة
            </Button>
          ) : null}
        </div>
      </Card>
    )
  }

  if (!selectedElement) {
    return (
      <EmptyState
        title="مساحة التأليف جاهزة"
        description="اختر عنصرًا أو مرحلة من الشجرة للتعديل، أو أضف عنصرًا تربويًا جديدًا من مكتبة العناصر."
      />
    )
  }

  const isNew = selectedElement.id === 'NEW-ELEMENT-DRAFT'
  const draftKey = `lesson_block:${isNew ? 'new' : selectedElement.id}`
  const isVirtual = selectedElement.id.endsWith('-CTX') || selectedElement.id.endsWith('-STARTER')
  const elementType = (selectedElement.elementType as LessonElementType) || 'explanation'

  const writeDraft = (patch: Partial<AuthoringElementInput>) => {
    drafts.write(draftKey, {
      ...selectedElement,
      ...patch,
      kind: ELEMENT_TYPE_META[(patch.elementType ?? elementType) as LessonElementType].legacyKind,
    })
  }

  return (
    <Card className="mx-auto max-w-[720px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-3">
        <h2 className="text-[20px] font-extrabold text-primary">
          {isNew
            ? 'تأليف عنصر تعليمي جديد'
            : (selectedElement.title ?? ELEMENT_TYPE_META[elementType].labelAr)}
        </h2>
        <span className="text-[15px] font-semibold text-muted">
          {isVirtual ? 'عنصر مشتق تلقائيًا للعرض' : `المعرّف: ${selectedElement.id}`}
        </span>
      </div>

      <fieldset disabled={busy || isVirtual} className="min-w-0 space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="نوع العنصر التعليمي">
            <select
              className={inputClass}
              value={elementType}
              onChange={(e) => writeDraft({ elementType: e.target.value })}
            >
              {LESSON_ELEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ELEMENT_TYPE_META[t].labelAr}
                </option>
              ))}
            </select>
          </Field>

          <Field label="المرحلة التعليمية">
            <select
              className={inputClass}
              value={selectedElement.stageId ?? ''}
              onChange={(e) => writeDraft({ stageId: e.target.value || null })}
            >
              <option value="">تلقائي حسب النوع</option>
              {stages
                .filter((st) => !st.id.includes('-LEGACY-'))
                .map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title}
                  </option>
                ))}
            </select>
          </Field>

          <Field label="المحور الرسمي">
            <select
              className={inputClass}
              value={selectedElement.sectionId ?? ''}
              onChange={(e) => writeDraft({ sectionId: e.target.value || null })}
            >
              <option value="">عام على مستوى الوحدة</option>
              {sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.title}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="عنوان الفكرة أو العنصر">
          <input
            className={inputClass}
            value={selectedElement.title ?? ''}
            onChange={(e) => writeDraft({ title: e.target.value || null })}
            placeholder={ELEMENT_TYPE_META[elementType].shortHintAr}
          />
        </Field>

        <TypedElementFields
          elementType={elementType}
          body={selectedElement.body}
          metadata={selectedElement.metadata}
          texts={texts}
          flashcards={flashcards}
          practiceItems={practiceItems}
          examQuestions={examQuestions}
          verbatimLocked={selectedElement.verbatimLocked}
          onChangeBody={(body) => writeDraft({ body })}
          onChangeMeta={(patch) =>
            writeDraft({ metadata: { ...selectedElement.metadata, ...patch } })
          }
        />
      </fieldset>

      {!isVirtual ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-border-soft pt-3">
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void onSaveEntity('lesson_block', isNew ? null : selectedElement.id, {
                  kind: ELEMENT_TYPE_META[elementType].legacyKind,
                  sectionId: selectedElement.sectionId,
                  stageId:
                    selectedElement.stageId && !selectedElement.stageId.includes('-LEGACY-')
                      ? selectedElement.stageId
                      : null,
                  title: selectedElement.title,
                  elementType,
                  pedagogicalFocus: selectedElement.pedagogicalFocus,
                  metadata: selectedElement.metadata,
                  originSource: selectedElement.originSource,
                  originRef: selectedElement.originRef,
                  verbatimLocked: selectedElement.verbatimLocked,
                  nodeIds: selectedElement.nodeIds,
                  body: selectedElement.body,
                  position: selectedElement.position,
                  status: selectedElement.status,
                })
              }
            >
              {busy ? 'جارٍ الحفظ...' : 'حفظ العنصر'}
            </Button>
            {drafts.drafts.has(draftKey) ? (
              <Button tone="ghost" disabled={busy} onClick={() => drafts.write(draftKey)}>
                تجاهل التعديل
              </Button>
            ) : null}
          </div>
          {!isNew ? (
            <Button
              tone="danger"
              disabled={busy}
              onClick={() => void onDeleteEntity('lesson_block', selectedElement.id)}
            >
              حذف ناعم
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}
