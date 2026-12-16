import { Button, Card, Field, inputClass } from '#/components/ui/primitives'
import { useEditorialForm } from '../../hooks/use-editor-drafts'
import { type FormState, text } from './form-state'
import { ItemVisibilityActions } from './ItemVisibilityActions'

export function FlashcardInlineEditor({
  editingId,
  initialValues,
  busy,
  onSave,
  onToggleVisibility,
  onDelete,
  onCancel,
}: {
  editingId: string | null
  initialValues: FormState
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onToggleVisibility?: () => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    'flashcard',
    editingId,
    initialValues,
    onCancel,
  )
  const isHidden = text(values, 'status') === 'archived'

  return (
    <Card className="space-y-3 border-2 border-primary bg-surface">
      <h3 className="text-[18px] font-bold text-primary">
        {editingId ? 'تعديل البطاقة مباشرة' : 'إضافة بطاقة جديدة'}
      </h3>
      <Field label="الوجه (السؤال)">
        <textarea
          rows={3}
          className={inputClass}
          value={text(values, 'front')}
          onChange={(event) => setValues({ ...values, front: event.target.value })}
        />
      </Field>
      <Field label="الظهر (الإجابة)">
        <textarea
          rows={4}
          className={inputClass}
          value={text(values, 'back')}
          onChange={(event) => setValues({ ...values, back: event.target.value })}
        />
      </Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="نوع البطاقة (اختياري)">
          <input
            className={inputClass}
            value={text(values, 'cardType')}
            onChange={(event) => setValues({ ...values, cardType: event.target.value || null })}
          />
        </Field>
        <Field label="الترتيب">
          <input
            type="number"
            className={inputClass}
            value={Number(values.position ?? 0)}
            onChange={(event) => setValues({ ...values, position: Number(event.target.value) })}
          />
        </Field>
        <Field label="الحالة">
          <select
            className={inputClass}
            value={text(values, 'status') || 'published'}
            onChange={(event) => setValues({ ...values, status: event.target.value })}
          >
            <option value="published">منشورة</option>
            <option value="draft">مسودة</option>
            <option value="archived">مؤرشفة</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ البطاقة'}
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId ? (
          <ItemVisibilityActions
            hidden={isHidden}
            busy={busy}
            hideLabel="إخفاء البطاقة"
            showLabel="إظهار البطاقة"
            deleteLabel="حذف البطاقة"
            onToggleVisibility={onToggleVisibility ? () => void onToggleVisibility() : undefined}
            onDelete={onDelete ? () => void onDelete() : undefined}
          />
        ) : null}
      </div>
    </Card>
  )
}
