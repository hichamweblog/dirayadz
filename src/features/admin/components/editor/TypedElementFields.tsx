import { Alert, Field, inputClass } from '#/components/ui/primitives'
import type { CmsRow } from '#/features/admin/components/cms/form-state'
import { linesToStringMatrix, tableRowsToLines } from '#/features/admin/logic/cms'
import type { ElementMetadata, LessonElementType } from '#/features/learning/logic/curriculum-model'

export function TypedElementFields({
  elementType,
  body,
  metadata,
  texts,
  flashcards,
  practiceItems,
  examQuestions,
  verbatimLocked,
  onChangeBody,
  onChangeMeta,
}: {
  elementType: LessonElementType
  body: string
  metadata: ElementMetadata
  texts: CmsRow[]
  flashcards: CmsRow[]
  practiceItems: CmsRow[]
  examQuestions: CmsRow[]
  verbatimLocked: boolean
  onChangeBody: (next: string) => void
  onChangeMeta: (patch: Partial<ElementMetadata>) => void
}) {
  const selectedText = texts.find((t) => String(t.id) === metadata.textId)

  if (elementType === 'scriptural_evidence') {
    return (
      <div className="space-y-3">
        <Field label="النص الشرعي الموثّق في القاعدة">
          <select
            className={inputClass}
            value={metadata.textId ?? ''}
            onChange={(e) => {
              const id = e.target.value
              const found = texts.find((t) => String(t.id) === id)
              onChangeMeta({ textId: id || undefined })
              if (found && !body.trim()) onChangeBody(String(found.body ?? ''))
            }}
          >
            <option value="">اختر آية أو حديثًا من مخزون الوحدة...</option>
            {texts.map((t) => (
              <option key={String(t.id)} value={String(t.id)}>
                [{String(t.kind)}] {String(t.body ?? '').slice(0, 75)}{' '}
                {t.reference ? `— ${String(t.reference)}` : ''}
              </option>
            ))}
          </select>
        </Field>
        {selectedText ? (
          <div className="rounded-control border-2 border-text bg-surface-tint p-3.5 text-[20px] leading-[2]">
            <p>{String(selectedText.body ?? '')}</p>
            <p className="mt-1 text-[15px] font-bold text-muted">
              المرجع الموثق: <bdi>{String(selectedText.reference ?? 'غير محدد')}</bdi>
            </p>
          </div>
        ) : null}
        {verbatimLocked ? (
          <Alert tone="info">
            حماية النص الشرعي مفعّلة لمنع تحوير الضبط أو المرجع. يقتصر التعديل هنا على وجه الاستدلال
            والشرح.
          </Alert>
        ) : (
          <Field label="نص الدليل الشرعي">
            <textarea
              className={`${inputClass} min-h-24 text-[20px]`}
              value={body}
              onChange={(e) => onChangeBody(e.target.value)}
            />
          </Field>
        )}
        <Field label="وجه الاستدلال من النص الشرعي (مطلوب تربويًا)">
          <textarea
            className={`${inputClass} min-h-24`}
            value={metadata.inferenceAspect ?? ''}
            onChange={(e) => onChangeMeta({ inferenceAspect: e.target.value })}
            placeholder="بيّن كيف يدل النص على الحكم أو الفكرة المطلوبة في المحور..."
          />
        </Field>
        <Field label="الكلمات المفتاحية للسند (مفصولة بفاصلة)">
          <input
            className={inputClass}
            value={(metadata.keywords ?? []).join('، ')}
            onChange={(e) =>
              onChangeMeta({
                keywords: e.target.value
                  .split(/[،,]/u)
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
      </div>
    )
  }

  if (elementType === 'concept_definition') {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="المعنى اللغوي">
            <textarea
              className={`${inputClass} min-h-24`}
              value={metadata.linguisticMeaning ?? ''}
              onChange={(e) => onChangeMeta({ linguisticMeaning: e.target.value })}
            />
          </Field>
          <Field label="التعريف الاصطلاحي المعتمد">
            <textarea
              className={`${inputClass} min-h-24`}
              value={metadata.technicalDefinition ?? body}
              onChange={(e) => {
                onChangeMeta({ technicalDefinition: e.target.value })
                if (!body.trim()) onChangeBody(e.target.value)
              }}
            />
          </Field>
        </div>
        <Field label="كيف يفهمها الطالب؟ (تبسيط ومثال مقرب)">
          <textarea
            className={`${inputClass} min-h-24`}
            value={metadata.simplifiedExplanation ?? ''}
            onChange={(e) => onChangeMeta({ simplifiedExplanation: e.target.value })}
          />
        </Field>
        <Field label="تفصيل أو شرح إضافي للمفهوم">
          <textarea
            className={`${inputClass} min-h-28 text-[20px] leading-[1.9]`}
            value={body}
            onChange={(e) => onChangeBody(e.target.value)}
          />
        </Field>
      </div>
    )
  }

  if (elementType === 'comparison') {
    const headersText = (metadata.headers ?? ['الوجه', 'العنصر الأول', 'العنصر الثاني']).join(' | ')
    const rowsLines = tableRowsToLines(metadata.rows ?? []).join('\n')
    return (
      <div className="space-y-3">
        <Field label="أعمدة المقارنة (مفصولة بـ |)">
          <input
            className={inputClass}
            value={headersText}
            onChange={(e) =>
              onChangeMeta({
                headers: e.target.value
                  .split('|')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="صفوف المقارنة (كل سطر صف، والخلايا مفصولة بـ |)">
          <textarea
            className={`${inputClass} min-h-36`}
            value={rowsLines}
            onChange={(e) =>
              onChangeMeta({ rows: linesToStringMatrix(e.target.value.split(/\r?\n/)) })
            }
          />
        </Field>
        <Field label="القاعدة الذهبية للتمييز">
          <input
            className={inputClass}
            value={metadata.goldenRule ?? ''}
            onChange={(e) => onChangeMeta({ goldenRule: e.target.value })}
          />
        </Field>
      </div>
    )
  }

  if (elementType === 'recall_check') {
    return (
      <div className="space-y-3">
        <Field label="سؤال الاسترجاع القصير">
          <textarea
            className={`${inputClass} min-h-24`}
            value={metadata.prompt ?? body}
            onChange={(e) => {
              onChangeMeta({ prompt: e.target.value })
              onChangeBody(e.target.value)
            }}
          />
        </Field>
        <Field label="الإجابة المتوقعة المختصرة">
          <textarea
            className={`${inputClass} min-h-24`}
            value={metadata.expectedAnswer ?? ''}
            onChange={(e) => onChangeMeta({ expectedAnswer: e.target.value })}
          />
        </Field>
        <Field label="ربط ببطاقة ذاكرة (اختياري)">
          <select
            className={inputClass}
            value={metadata.flashcardId ?? ''}
            onChange={(e) => onChangeMeta({ flashcardId: e.target.value || undefined })}
          >
            <option value="">دون ربط خارجي</option>
            {flashcards.map((fc) => (
              <option key={String(fc.id)} value={String(fc.id)}>
                {String(fc.front ?? '').slice(0, 80)}
              </option>
            ))}
          </select>
        </Field>
      </div>
    )
  }

  if (elementType === 'bac_methodology') {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="فعل الأمر المستهدف">
            <input
              className={inputClass}
              value={metadata.commandVerb ?? ''}
              onChange={(e) => onChangeMeta({ commandVerb: e.target.value })}
              placeholder="مثال: عرّف / استخرج / علّل / قارن"
            />
          </Field>
          <Field label="ربط بسؤال بكالوريا (اختياري)">
            <select
              className={inputClass}
              value={metadata.examQuestionId ?? ''}
              onChange={(e) => onChangeMeta({ examQuestionId: e.target.value || undefined })}
            >
              <option value="">دون ربط</option>
              {examQuestions.map((q) => (
                <option key={String(q.id)} value={String(q.id)}>
                  {String(q.prompt ?? '').slice(0, 80)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="النص أو السؤال المنهجي">
          <textarea
            className={`${inputClass} min-h-28 text-[20px]`}
            value={body}
            onChange={(e) => onChangeBody(e.target.value)}
          />
        </Field>
        <Field label="لماذا تأخذ هذه الإجابة العلامة الكاملة؟">
          <textarea
            className={`${inputClass} min-h-24`}
            value={metadata.methodologyTip ?? ''}
            onChange={(e) => onChangeMeta({ methodologyTip: e.target.value })}
          />
        </Field>
        <Field label="الخطأ الشائع الذي يقع فيه التلميذ">
          <input
            className={inputClass}
            value={metadata.commonMistake ?? ''}
            onChange={(e) => onChangeMeta({ commonMistake: e.target.value })}
          />
        </Field>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {elementType === 'starter' ? (
        <Field label="سؤال الانطلاق / الوضعية المحورية">
          <input
            className={inputClass}
            value={metadata.question ?? ''}
            onChange={(e) => onChangeMeta({ question: e.target.value })}
          />
        </Field>
      ) : null}
      {elementType === 'ruling_benefit' ? (
        <Field label="تصنيف المعلومة">
          <select
            className={inputClass}
            value={metadata.subtype ?? 'benefit'}
            onChange={(e) =>
              onChangeMeta({
                subtype: e.target.value as 'ruling' | 'benefit' | 'method_rule' | 'exam_trap',
              })
            }
          >
            <option value="ruling">حكم شرعي (وجوب / تحريم / ندب)</option>
            <option value="benefit">فائدة مستنبطة (بيان / حث / تحذير)</option>
            <option value="method_rule">قاعدة منهجية وضابط تمييز</option>
            <option value="exam_trap">تنبيه خطأ تصحيح</option>
          </select>
        </Field>
      ) : null}
      {elementType === 'applied_exercise' ? (
        <Field label="ربط بتمرين من مخزون التدريب (اختياري)">
          <select
            className={inputClass}
            value={metadata.practiceId ?? ''}
            onChange={(e) => onChangeMeta({ practiceId: e.target.value || undefined })}
          >
            <option value="">عرض نص التمرين أدناه</option>
            {practiceItems.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {String(p.prompt ?? '').slice(0, 80)}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="المحتوى العلمي للعنصر">
        <textarea
          className={`${inputClass} min-h-44 text-[20px] leading-[1.9]`}
          value={body}
          onChange={(e) => onChangeBody(e.target.value)}
        />
      </Field>
      {elementType === 'explanation' || elementType === 'example' ? (
        <Field label="تبسيط سريع أو مثال مقرب (كيف يفهمها الطالب؟)">
          <textarea
            className={`${inputClass} min-h-20`}
            value={metadata.simplifiedExplanation ?? ''}
            onChange={(e) => onChangeMeta({ simplifiedExplanation: e.target.value })}
          />
        </Field>
      ) : null}
    </div>
  )
}
