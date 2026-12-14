import { useEffect, useState } from 'react'
import { Button, Card, Field, inputClass } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { saveMindmapMetaFn } from '#/features/admin/server/content.fns'
import { type CmsRow, type FormState, field, text } from './form-state'
import { ExamForm, PositionStatus, PracticeForm } from './PracticeAndExamForms'

export function EntityForm({
  entity,
  unitId,
  editingId,
  values,
  setValues,
  sections,
  mindmap,
  mindmapNodes,
  busy,
  onMetaSaved,
}: {
  entity: CmsEntity
  unitId: string
  editingId: string | null
  values: FormState
  setValues: (next: FormState) => void
  sections: CmsRow[]
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  busy: boolean
  onMetaSaved: (result: { ok: boolean; message?: string }, notice?: string) => Promise<void>
}) {
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  switch (entity) {
    case 'section':
      return (
        <div className="space-y-3">
          <Field label="عنوان القسم">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="مقدمة القسم (اختياري)">
            <textarea
              className={`${inputClass} min-h-24`}
              value={text(values, 'intro')}
              onChange={(event) => update('intro', event.target.value || null)}
            />
          </Field>
          <PositionStatus values={values} update={update} showStatus={false} />
        </div>
      )

    case 'mindmap':
      return (
        <div className="space-y-4">
          <MindmapMetaCard unitId={unitId} mindmap={mindmap} busy={busy} onSaved={onMetaSaved} />
          <div className="space-y-3">
            <Field label="الفرع الأب">
              <select
                className={inputClass}
                value={text(values, 'parentId')}
                onChange={(event) => update('parentId', event.target.value || null)}
              >
                <option value="">فرع رئيسي (متصل بالجذر)</option>
                {mindmapNodes
                  .filter((node) => String(node.id) !== editingId)
                  .map((node) => (
                    <option key={String(node.id)} value={String(node.id)}>
                      {String(node.title ?? node.id)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="عنوان العقدة في الخريطة">
              <input
                className={inputClass}
                value={text(values, 'title')}
                onChange={(event) => update('title', event.target.value)}
              />
            </Field>
            <PositionStatus values={values} update={update} showStatus={false} />
          </div>
        </div>
      )

    case 'lesson_block':
    case 'memorization':
      return (
        <div className="space-y-3">
          {entity === 'lesson_block' ? (
            <Field label="نوع المقطع">
              <select
                className={inputClass}
                value={text(values, 'kind')}
                onChange={(event) => update('kind', event.target.value)}
              >
                <option value="narrative">شرح</option>
                <option value="introduction">مقدمة</option>
                <option value="methodology">منهجية</option>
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
              <option value="">بدون قسم</option>
              {sections.map((section) => (
                <option key={String(section.id)} value={String(section.id)}>
                  {String(section.title ?? section.id)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="النص">
            <textarea
              className={`${inputClass} min-h-56`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <PositionStatus values={values} update={update} />
        </div>
      )

    case 'flashcard':
      return (
        <div className="space-y-3">
          <Field label="الوجه">
            <textarea
              className={`${inputClass} min-h-20`}
              value={text(values, 'front')}
              onChange={(event) => update('front', event.target.value)}
            />
          </Field>
          <Field label="الظهر">
            <textarea
              className={`${inputClass} min-h-24`}
              value={text(values, 'back')}
              onChange={(event) => update('back', event.target.value)}
            />
          </Field>
          <Field label="نوع البطاقة">
            <input
              className={inputClass}
              value={text(values, 'cardType')}
              onChange={(event) => update('cardType', event.target.value || null)}
            />
          </Field>
          <PositionStatus values={values} update={update} />
        </div>
      )

    case 'practice':
      return <PracticeForm values={values} setValues={setValues} />

    case 'exam_question':
      return <ExamForm values={values} setValues={setValues} />

    case 'religious_text':
      return (
        <div className="space-y-3">
          <Field label="النوع">
            <select
              className={inputClass}
              value={text(values, 'kind')}
              onChange={(event) => update('kind', event.target.value)}
            >
              <option value="quran">آية</option>
              <option value="hadith">حديث</option>
              <option value="athar">أثر</option>
              <option value="figh_text">نص فقهي</option>
              <option value="historical_document">وثيقة تاريخية</option>
            </select>
          </Field>
          <Field label="النص" hint="لا تُعدّل الآيات أو الأحاديث إلا بنقل حرفي موثّق.">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="المرجع">
              <input
                className={inputClass}
                value={text(values, 'reference')}
                onChange={(event) => update('reference', event.target.value || null)}
              />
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
            <Field label="تصنيف المصدر الأصلي">
              <input
                className={inputClass}
                value={text(values, 'sourceKind') || text(values, 'kind')}
                readOnly
              />
            </Field>
          </div>
          <PositionStatus values={values} update={update} showStatus={false} />
        </div>
      )

    case 'content_table':
    case 'distinction_table':
      return (
        <div className="space-y-3">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="الأعمدة (مفصولة بفاصلة)">
            <input
              className={inputClass}
              value={(
                (field(values, entity === 'content_table' ? 'header' : 'columns') as string[]) ?? []
              ).join(', ')}
              onChange={(event) =>
                update(
                  entity === 'content_table' ? 'header' : 'columns',
                  event.target.value.split(/[,،]/).map((cell) => cell.trim()),
                )
              }
            />
          </Field>
          <Field label="الصفوف (كل سطر صف، الخلايا بـ |)">
            <textarea
              className={`${inputClass} min-h-32 font-mono`}
              value={((field(values, 'rows') as string[]) ?? []).join('\n')}
              onChange={(event) => update('rows', event.target.value.split('\n'))}
            />
          </Field>
          {entity === 'distinction_table' ? (
            <Field label="القاعدة الذهبية">
              <textarea
                className={`${inputClass} min-h-16`}
                value={text(values, 'goldenRule')}
                onChange={(event) => update('goldenRule', event.target.value || null)}
              />
            </Field>
          ) : null}
          <PositionStatus values={values} update={update} />
        </div>
      )

    case 'rule':
    case 'benefit':
      return (
        <div className="space-y-3">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="المحتوى">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <PositionStatus values={values} update={update} showStatus={false} />
        </div>
      )
  }
}

function MindmapMetaCard({
  unitId,
  mindmap,
  busy,
  onSaved,
}: {
  unitId: string
  mindmap: CmsRow | null
  busy: boolean
  onSaved: (result: { ok: boolean; message?: string }, notice?: string) => Promise<void>
}) {
  const [title, setTitle] = useState(String(mindmap?.title ?? ''))
  const [rootTitle, setRootTitle] = useState(String(mindmap?.root_title ?? ''))

  useEffect(() => {
    setTitle(String(mindmap?.title ?? ''))
    setRootTitle(String(mindmap?.root_title ?? ''))
  }, [mindmap])

  async function saveMeta() {
    const result = await saveMindmapMetaFn({
      data: {
        unitId,
        title: title.trim() || `خريطة ${unitId}`,
        rootTitle: rootTitle.trim() || title.trim() || unitId,
        mapType: typeof mindmap?.map_type === 'string' ? mindmap.map_type : null,
      },
    })
    await onSaved(result, 'تم حفظ عنوان الخريطة الذهنية.')
  }

  return (
    <Card className="space-y-2 bg-surface-soft/60">
      <p className="text-[15px] font-semibold text-secondary">بيانات الخريطة الرئيسية</p>
      <div className="grid gap-2 md:grid-cols-2">
        <Field label="عنوان الخريطة">
          <input
            className={inputClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="العقدة الجذرية">
          <input
            className={inputClass}
            value={rootTitle}
            onChange={(event) => setRootTitle(event.target.value)}
          />
        </Field>
      </div>
      <Button
        size="sm"
        tone="secondary"
        disabled={busy || !title.trim() || !rootTitle.trim()}
        onClick={() => void saveMeta()}
      >
        حفظ بيانات الخريطة
      </Button>
    </Card>
  )
}
