import { useRef, useState } from 'react'
import { Button, Field, inputClass } from '#/components/ui/primitives'
import {
  BookSegments,
  InlineFormattedText,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import type { ReligiousText } from '#/features/learning/server/lesson.fns'
import { useEditorialForm } from '../../hooks/use-editor-drafts'
import { BookFormatToolbar } from './BookFormatToolbar'
import { type FormState, text } from './form-state'
import { ItemVisibilityActions } from './ItemVisibilityActions'
import { ExamForm } from './PracticeAndExamForms'

export function ExamInlineEditor({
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
    'exam_question',
    editingId,
    initialValues,
    onCancel,
  )
  const [showPassagePreview, setShowPassagePreview] = useState(true)
  const passageRef = useRef<HTMLTextAreaElement | null>(null)

  const selectedTextId = text(values, 'textId')
  const matchedText = selectedTextId ? texts.find((item) => item.id === selectedTextId) : null
  const passageText = text(values, 'passage')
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

      <div className="space-y-2">
        <span className="block text-[15px] font-semibold text-text">النص المقترح / السياق</span>
        <BookFormatToolbar
          textareaRef={passageRef}
          value={passageText}
          onChange={(next) => setValues({ ...values, passage: next || null })}
          showPreview={showPassagePreview}
          onTogglePreview={() => setShowPassagePreview((prev) => !prev)}
        />
        <textarea
          ref={passageRef}
          className={`${inputClass} min-h-28 font-sans leading-8`}
          value={passageText}
          onChange={(event) => setValues({ ...values, passage: event.target.value || null })}
          placeholder="أدخل نص الموضوع أو السند التمهيدي مع علامات الكتاب عند الحاجة..."
        />
        {showPassagePreview && passageText.trim() ? (
          <div className="rounded-control border-2 border-border bg-surface-soft p-3.5">
            <p className="mb-1.5 text-[13px] font-bold text-secondary">معاينة النص للطالب</p>
            <BookSegments body={passageText} />
          </div>
        ) : null}
      </div>

      {promptText.trim() ? (
        <div className="rounded-control border-2 border-border bg-surface-soft p-3">
          <p className="mb-1 text-[13px] font-bold text-secondary">معاينة تعليمة الامتحان</p>
          <p className="text-[18px] leading-8 font-medium text-text">
            <InlineFormattedText text={promptText} />
          </p>
        </div>
      ) : null}

      <ExamForm values={values} setValues={setValues} hidePassage />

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
