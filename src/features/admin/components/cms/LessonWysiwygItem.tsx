import { useRef, useState } from 'react'
import { Badge, Button, Field, inputClass } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { STATUS_LABELS, STATUS_TONES } from '#/features/admin/logic/wysiwyg'
import {
  BookSegments,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import type { ReligiousText } from '#/features/learning/server/lesson.fns'
import { useEditorialForm } from '../../hooks/use-editor-drafts'
import { BookFormatToolbar } from './BookFormatToolbar'
import { type CmsRow, type FormState, text } from './form-state'

export function InlineTextBlockEditor({
  entity,
  editingId,
  initialValues,
  sections,
  busy,
  onSave,
  onDelete,
  onCancel,
}: {
  entity: 'lesson_block' | 'memorization'
  editingId: string | null
  initialValues: FormState
  sections: CmsRow[]
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(entity, editingId, initialValues, onCancel)
  const [livePreview, setLivePreview] = useState(true)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const body = text(values, 'body')
  const update = (key: string, nextVal: unknown) => setValues({ ...values, [key]: nextVal })

  return (
    <div className="space-y-3 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm">
      <BookFormatToolbar
        textareaRef={textareaRef}
        value={body}
        onChange={(nextBody) => update('body', nextBody)}
        showPreview={livePreview}
        onTogglePreview={() => setLivePreview((v) => !v)}
      />

      <div className={livePreview ? 'grid gap-4 lg:grid-cols-2' : 'space-y-3'}>
        <div className="space-y-3">
          <Field label={entity === 'memorization' ? 'نص العنصر المفاهيمي' : 'نص الفقرة'}>
            <textarea
              ref={textareaRef}
              rows={9}
              className={`${inputClass} min-h-48 text-[17px] leading-8`}
              value={body}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          {entity === 'memorization' ? (
            <div className="space-y-3 rounded-control border-2 border-border bg-surface-soft/50 p-3">
              <Field label="عنوان العنصر المفاهيمي (مثال: تعريف العقيدة لغة واصطلاحًا)">
                <input
                  type="text"
                  className={inputClass}
                  value={text(values, 'title')}
                  onChange={(event) => update('title', event.target.value || null)}
                  placeholder="عنوان مختصر يظهر فوق نص التسميع..."
                />
              </Field>
              <Field label="عبارات تُخفى لاستذكارها غيبًا (عبارة في كل سطر)">
                <textarea
                  rows={3}
                  className={inputClass}
                  value={
                    Array.isArray(values.hiddenPhrases)
                      ? values.hiddenPhrases.map((p) => String(p)).join('\n')
                      : ''
                  }
                  onChange={(event) =>
                    update(
                      'hiddenPhrases',
                      event.target.value
                        .split(/\n|،/)
                        .map((phrase) => phrase.trim())
                        .filter(Boolean),
                    )
                  }
                  placeholder={'الإفراد والربط\nإفراد الله تعالى بالعبادة'}
                />
              </Field>
              <label className="flex min-h-12 items-center gap-3 text-[15px] font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={values.isOfficialConceptual !== false}
                  onChange={(event) => update('isOfficialConceptual', event.target.checked)}
                />
                عنصر مفاهيمي رسمي مقرر (يظهر في تبويب «احفظ»)
              </label>
            </div>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {entity === 'lesson_block' ? (
              <Field label="النوع">
                <select
                  className={inputClass}
                  value={text(values, 'kind') || 'narrative'}
                  onChange={(event) => update('kind', event.target.value)}
                >
                  <option value="narrative">شرح مفصل</option>
                  <option value="introduction">مدخل وتمهيد</option>
                  <option value="methodology">منهجية وقواعد الإجابة</option>
                  <option value="memorization">حفظ</option>
                </select>
              </Field>
            ) : null}
            <Field label="القسم">
              <select
                className={inputClass}
                value={text(values, 'sectionId')}
                onChange={(event) => update('sectionId', event.target.value || null)}
              >
                <option value="">بدون قسم (المدخل/العام)</option>
                {sections.map((section) => (
                  <option key={String(section.id)} value={String(section.id)}>
                    {String(section.title ?? section.id)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="الحالة">
              <select
                className={inputClass}
                value={text(values, 'status') || 'published'}
                onChange={(event) => update('status', event.target.value)}
              >
                <option value="published">منشور</option>
                <option value="draft">مسودة</option>
                <option value="archived">مؤرشف</option>
              </select>
            </Field>
            <Field label="ترتيب العرض">
              <input
                className={inputClass}
                type="number"
                min={0}
                max={100000}
                value={text(values, 'position')}
                onChange={(event) => update('position', Number(event.target.value))}
              />
            </Field>
          </div>
        </div>

        {livePreview ? (
          <div className="rounded-control border-2 border-border bg-surface-soft p-3.5">
            <p className="mb-2 text-[13px] font-bold text-secondary">معاينة عرض الطالب مباشرة</p>
            {body.trim() ? (
              <BookSegments body={body} />
            ) : (
              <p className="text-[15px] text-muted">اكتب النص لتظهر المعاينة المنسّقة هنا…</p>
            )}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId && onDelete ? (
          <Button size="sm" tone="danger" disabled={busy} onClick={() => void onDelete()}>
            حذف
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function InlineSectionHeaderEditor({
  editingId,
  initialValues,
  busy,
  onSave,
  onDelete,
  onCancel,
}: {
  editingId: string | null
  initialValues: FormState
  busy: boolean
  onSave: (values: FormState) => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    'section',
    editingId,
    initialValues,
    onCancel,
  )
  const update = (key: string, nextVal: unknown) => setValues({ ...values, [key]: nextVal })

  return (
    <div className="space-y-3 rounded-card border-2 border-text bg-surface-soft p-4">
      <div className="grid gap-3 md:grid-cols-[1fr_110px]">
        <Field label="عنوان العنصر / القسم">
          <input
            className={inputClass}
            value={text(values, 'title')}
            onChange={(event) => update('title', event.target.value)}
            placeholder="مثال: أولاً: مفهوم العقيدة الإسلامية"
          />
        </Field>
        <Field label="الترتيب">
          <input
            type="number"
            className={inputClass}
            value={Number(values.position ?? 0)}
            onChange={(event) => update('position', Number(event.target.value))}
          />
        </Field>
      </div>
      <Field label="مقدمة قصيرة تحت العنوان (اختياري)">
        <textarea
          rows={2}
          className={inputClass}
          value={text(values, 'intro')}
          onChange={(event) => update('intro', event.target.value || null)}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
            حفظ القسم
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
            إلغاء
          </Button>
        </div>
        {editingId && onDelete ? (
          <Button size="sm" tone="danger" disabled={busy} onClick={() => void onDelete()}>
            حذف القسم
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function InlineSimpleItemCard({
  entity,
  item,
  rawRow,
  isEditing,
  busy,
  onStartEdit,
  onSave,
  onDelete,
  onCancel,
}: {
  entity: Extract<CmsEntity, 'rule' | 'benefit' | 'religious_text'>
  item: { id: string; title?: string; body: string; textObj?: ReligiousText }
  rawRow: CmsRow | null
  isEditing: boolean
  busy: boolean
  onStartEdit: () => void
  onSave: (values: FormState) => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
}) {
  const { values, setValues, cancel } = useEditorialForm(
    entity,
    rawRow ? item.id : null,
    {
      kind: rawRow?.kind ?? 'quran',
      title: rawRow?.title ?? '',
      body: rawRow?.body ?? '',
      reference: rawRow?.reference ?? null,
      surah: rawRow?.surah ?? null,
      ayah: rawRow?.ayah ?? null,
      sourceKind: rawRow?.source_kind ?? rawRow?.kind ?? 'quran',
      position: Number(rawRow?.position ?? 0),
    },
    onCancel,
  )

  const update = (key: string, nextVal: unknown) => setValues({ ...values, [key]: nextVal })

  if (isEditing) {
    return (
      <div className="space-y-3 rounded-control border-2 border-text bg-surface p-3.5">
        {entity === 'religious_text' ? (
          <div className="grid gap-2 md:grid-cols-4">
            <Field label="النوع">
              <select
                className={inputClass}
                value={text(values, 'kind')}
                onChange={(event) => update('kind', event.target.value)}
              >
                <option value="quran">آية قرآنية</option>
                <option value="hadith">حديث شريف</option>
                <option value="athar">أثر</option>
                <option value="figh_text">نص فقهي</option>
                <option value="historical_document">وثيقة تاريخية</option>
              </select>
            </Field>
            <Field label="السورة">
              <input
                className={inputClass}
                value={text(values, 'surah')}
                onChange={(event) => update('surah', event.target.value || null)}
              />
            </Field>
            <Field label="الآية">
              <input
                className={inputClass}
                value={text(values, 'ayah')}
                onChange={(event) => update('ayah', event.target.value || null)}
              />
            </Field>
            <Field label="المرجع">
              <input
                className={inputClass}
                value={text(values, 'reference')}
                onChange={(event) => update('reference', event.target.value || null)}
              />
            </Field>
          </div>
        ) : (
          <Field label="العنوان">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
        )}
        <Field label={entity === 'religious_text' ? 'النص الشرعي الموثّق' : 'المحتوى'}>
          <textarea
            rows={3}
            className={inputClass}
            value={text(values, 'body')}
            onChange={(event) => update('body', event.target.value)}
          />
        </Field>
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void onSave(values)}>
              حفظ
            </Button>
            <Button size="sm" tone="ghost" disabled={busy} onClick={cancel}>
              إلغاء
            </Button>
          </div>
          {rawRow && onDelete ? (
            <Button size="sm" tone="danger" disabled={busy} onClick={() => void onDelete()}>
              حذف
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="group relative rounded-control border-2 border-transparent p-2 transition hover:border-border hover:bg-surface">
      <div className="mb-1 flex justify-end">
        <button
          type="button"
          onClick={onStartEdit}
          className="min-h-8 rounded-control border-2 border-border bg-surface px-2.5 text-[13px] font-semibold text-primary hover:bg-surface-soft"
        >
          تعديل
        </button>
      </div>
      {entity === 'religious_text' && item.textObj ? (
        <ScripturalSourceCard source={item.textObj} />
      ) : (
        <p className="text-[17px] leading-8 text-text">
          {item.title ? <strong className="font-bold text-primary">{item.title}: </strong> : null}
          {item.body}
        </p>
      )}
    </div>
  )
}

export function EditableStatusRibbon({ status, onEdit }: { status?: string; onEdit: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {status ? (
        <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{STATUS_LABELS[status] ?? status}</Badge>
      ) : null}
      <button
        type="button"
        onClick={onEdit}
        className="min-h-8 rounded-control border-2 border-border bg-surface px-2.5 text-[13px] font-bold text-primary hover:bg-surface-soft"
      >
        تعديل مباشر
      </button>
    </div>
  )
}
