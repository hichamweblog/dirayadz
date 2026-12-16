import { Button, Field, inputClass } from '#/components/ui/primitives'
import {
  InlineFormattedText,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import type { ReligiousText } from '#/features/learning/server/lesson.fns'
import { useEditorialForm } from '../../hooks/use-editor-drafts'
import { type FormState, text } from './form-state'
import { ItemVisibilityActions } from './ItemVisibilityActions'
import { PracticeForm } from './PracticeAndExamForms'

export function PracticeInlineEditor({
  editingId,
  initialValues,
  texts,
  busy,
  onSave,
  onToggleVisibility,
  onDelete,
  onCancel,
}: {
  editingId: string | null
  initialValues: FormState
  texts: ReligiousText[]
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onToggleVisibility?: () => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    'practice',
    editingId,
    initialValues,
    onCancel,
  )
  const selectedTextId = text(values, 'textId')
  const matchedText = selectedTextId ? texts.find((t) => t.id === selectedTextId) : null
  const promptText = text(values, 'prompt')
  const isHidden = text(values, 'status') === 'archived'

  return (
    <div className="space-y-4">
      <Field label="السند الشرعي المرتبط بالسؤال (اختياري — يظهر في بطاقة السند فوق السؤال)">
        <select
          className={inputClass}
          value={selectedTextId}
          onChange={(event) => setValues({ ...values, textId: event.target.value || null })}
        >
          <option value="">بدون سند شرعي مرفق</option>
          {texts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.kind} — {item.body.slice(0, 70)}
            </option>
          ))}
        </select>
      </Field>

      {matchedText ? <ScripturalSourceCard source={matchedText} /> : null}

      {promptText.trim() ? (
        <div className="rounded-control border-2 border-border bg-surface-soft p-3">
          <p className="mb-1 text-[13px] font-bold text-secondary">معاينة عرض السؤال للطالب</p>
          <p className="lesson-prose text-[18px]">
            <InlineFormattedText text={promptText} />
          </p>
        </div>
      ) : null}

      <PracticeForm values={values} setValues={setValues} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ السؤال'}
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId ? (
          <ItemVisibilityActions
            hidden={isHidden}
            busy={busy}
            hideLabel="إخفاء السؤال"
            showLabel="إظهار السؤال"
            deleteLabel="حذف السؤال"
            onToggleVisibility={onToggleVisibility ? () => void onToggleVisibility() : undefined}
            onDelete={onDelete ? () => void onDelete() : undefined}
          />
        ) : null}
      </div>
    </div>
  )
}
