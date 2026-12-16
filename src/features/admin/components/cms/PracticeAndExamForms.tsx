import { Button, Field, inputClass } from '#/components/ui/primitives'
import { COMMAND_VERB_PROFILES } from '#/features/learning/logic/answering'
import {
  ALL_SELECTION_MODES,
  isInteractiveMode,
  type PracticeSelectionMode,
  SELECTION_MODE_LABELS,
} from '#/features/learning/logic/interactive-practice'
import { PartConcepts, PrimaryConcept } from './ConceptFields'
import { type FormState, field, num, text } from './form-state'
import { InteractivePracticeFormFields } from './InteractivePracticeFormFields'

export function PositionStatus({
  values,
  update,
  showStatus = true,
}: {
  values: FormState
  update: (key: string, value: unknown) => void
  showStatus?: boolean
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="الترتيب">
        <input
          type="number"
          className={inputClass}
          value={num(values, 'position')}
          onChange={(event) => update('position', Number(event.target.value))}
        />
      </Field>
      {showStatus ? (
        <Field label="الحالة">
          <select
            className={inputClass}
            value={text(values, 'status')}
            onChange={(event) => update('status', event.target.value)}
          >
            <option value="draft">مسودة</option>
            <option value="published">منشورة</option>
            <option value="archived">مؤرشفة</option>
          </select>
        </Field>
      ) : null}
    </div>
  )
}

export function PracticeForm({
  values,
  setValues,
}: {
  values: FormState
  setValues: (next: FormState) => void
}) {
  const choices = (field(values, 'choices') as { id: string; body: string }[]) ?? []
  const correctChoiceIds = (field(values, 'correctChoiceIds') as string[]) ?? []
  const selectionMode = text(values, 'selectionMode') || 'single'
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  return (
    <div className="space-y-3">
      <PrimaryConcept
        id={text(values, 'primaryNodeId')}
        change={(id) => update('primaryNodeId', id)}
      />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="النوع">
          <select
            className={inputClass}
            value={text(values, 'kind')}
            onChange={(event) => update('kind', event.target.value)}
          >
            <option value="practice">تدريب</option>
            <option value="comprehension">فهم</option>
            <option value="drill">تمرين سريع</option>
          </select>
        </Field>
        <Field label="طريقة الإجابة">
          <select
            className={inputClass}
            value={selectionMode}
            onChange={(event) => {
              const mode = event.target.value as PracticeSelectionMode
              const isTrueFalse = mode === 'true_false'
              setValues({
                ...values,
                selectionMode: mode,
                choices: isTrueFalse
                  ? [
                      { id: 'true', body: 'صواب' },
                      { id: 'false', body: 'خطأ' },
                    ]
                  : choices.length >= 2 && choices[0]?.id !== 'true'
                    ? choices
                    : [
                        { id: 'a', body: '' },
                        { id: 'b', body: '' },
                        { id: 'c', body: '' },
                        { id: 'd', body: '' },
                      ],
                correctChoiceIds:
                  mode === 'open' || mode === 'fill_blank' || isInteractiveMode(mode)
                    ? []
                    : isTrueFalse
                      ? ['true']
                      : mode === 'single'
                        ? correctChoiceIds.slice(0, 1)
                        : correctChoiceIds,
              })
            }}
          >
            {ALL_SELECTION_MODES.map((m) => (
              <option key={m} value={m}>
                {SELECTION_MODE_LABELS[m]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="الصعوبة (1–5)">
          <input
            type="number"
            min={1}
            max={5}
            className={inputClass}
            value={num(values, 'difficulty')}
            onChange={(event) => update('difficulty', Number(event.target.value))}
          />
        </Field>
      </div>
      <Field label="السؤال">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'prompt')}
          onChange={(event) => update('prompt', event.target.value)}
        />
      </Field>

      {isInteractiveMode(selectionMode) ? (
        <InteractivePracticeFormFields mode={selectionMode} values={values} setValues={setValues} />
      ) : selectionMode === 'open' ? (
        <>
          <Field label="الإجابة النموذجية (لا تُرسل قبل تسليم إجابتك)">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'modelAnswer')}
              onChange={(event) => update('modelAnswer', event.target.value)}
            />
          </Field>
          <Field label="عناصر التحقق الذاتي (عنصر في كل سطر)">
            <textarea
              className={`${inputClass} min-h-24`}
              value={((field(values, 'selfCheckCriteria') as string[]) ?? []).join('\n')}
              onChange={(event) =>
                update(
                  'selfCheckCriteria',
                  event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                )
              }
            />
          </Field>
        </>
      ) : selectionMode === 'fill_blank' ? (
        <Field label="الكلمة أو العبارة الصحيحة (افصل بين البدائل المقبولة بعلامة |)">
          <input
            type="text"
            className={inputClass}
            value={text(values, 'modelAnswer')}
            onChange={(event) => update('modelAnswer', event.target.value)}
            placeholder="مثال: حفظ الدين | الدين"
          />
        </Field>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-[15px] font-semibold">
            الخيارات — {selectionMode === 'multiple' ? 'حدّد كل ما هو صحيح' : 'حدّد الإجابة الصحيحة'}
          </legend>
          {choices.map((choice, index) => (
            <div key={choice.id} className="flex items-center gap-2">
              <input
                type={selectionMode === 'multiple' ? 'checkbox' : 'radio'}
                name="correct-choice"
                checked={correctChoiceIds.includes(choice.id)}
                onChange={() => {
                  const nextIds =
                    selectionMode === 'multiple'
                      ? correctChoiceIds.includes(choice.id)
                        ? correctChoiceIds.filter((id) => id !== choice.id)
                        : [...correctChoiceIds, choice.id]
                      : [choice.id]
                  update('correctChoiceIds', nextIds)
                }}
                aria-label={`الخيار ${choice.id} ${selectionMode === 'multiple' ? 'ضمن الإجابات الصحيحة' : 'هو الإجابة الصحيحة'}`}
                className="h-5 w-5"
              />
              <span className="w-10 text-[15px] font-semibold text-muted">{choice.id}</span>
              <input
                className={inputClass}
                value={choice.body}
                onChange={(event) => {
                  const next = choices.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, body: event.target.value } : item,
                  )
                  update('choices', next)
                }}
              />
            </div>
          ))}
        </fieldset>
      )}

      <Field
        label={
          selectionMode === 'open'
            ? 'توجيه منهجي (يظهر بعد التسليم)'
            : 'التفسير (لا يُرسل للطالب قبل الإجابة)'
        }
      >
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'explanation')}
          onChange={(event) => update('explanation', event.target.value)}
        />
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="المهارة (اختياري)">
          <input
            className={inputClass}
            value={text(values, 'skill')}
            onChange={(event) => update('skill', event.target.value || null)}
          />
        </Field>
        <Field label="المصدر (اختياري)">
          <input
            className={inputClass}
            value={text(values, 'source')}
            onChange={(event) => update('source', event.target.value || null)}
          />
        </Field>
      </div>
      <label className="flex min-h-12 items-center gap-3 text-[16px]">
        <input
          type="checkbox"
          checked={field(values, 'countsForMastery') !== false}
          onChange={(event) => update('countsForMastery', event.target.checked)}
          className="h-5 w-5"
        />
        يُحتسب ضمن دقّة التدريب
      </label>
      <PositionStatus values={values} update={update} />
    </div>
  )
}

type SubQuestion = {
  nodeIds?: string[]
  id?: string | null
  uid?: string
  label: string
  prompt: string
  commandVerb: string | null
  modelAnswer: string
  criteria: string[]
  position: number
}

export function ExamForm({
  values,
  setValues,
  hidePassage = false,
}: {
  values: FormState
  setValues: (next: FormState) => void
  hidePassage?: boolean
}) {
  const subs = (field(values, 'subQuestions') as SubQuestion[]) ?? []
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  function updateSub(index: number, patch: Partial<SubQuestion>) {
    update(
      'subQuestions',
      subs.map((sub, itemIndex) => (itemIndex === index ? { ...sub, ...patch } : sub)),
    )
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="النوع">
          <select
            className={inputClass}
            value={text(values, 'kind')}
            onChange={(event) => update('kind', event.target.value)}
          >
            <option value="bac">منسوب إلى البكالوريا</option>
            <option value="suggested">مقترح</option>
            <option value="extraction">استخراج</option>
          </select>
        </Field>
        <Field label="السنة">
          <input
            type="number"
            className={inputClass}
            value={text(values, 'year')}
            onChange={(event) =>
              update('year', event.target.value ? Number(event.target.value) : null)
            }
          />
        </Field>
        <Field label="الموضوع">
          <input
            className={inputClass}
            value={text(values, 'topic')}
            onChange={(event) => update('topic', event.target.value || null)}
          />
        </Field>
        <Field label="المصدر (اختياري)">
          <input
            className={inputClass}
            value={text(values, 'source')}
            onChange={(event) => update('source', event.target.value || null)}
          />
        </Field>
      </div>
      {hidePassage ? null : (
        <Field label="النص المقترح">
          <textarea
            className={`${inputClass} min-h-24`}
            value={text(values, 'passage')}
            onChange={(event) => update('passage', event.target.value || null)}
          />
        </Field>
      )}
      <Field label="تعليمة الامتحان">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'prompt')}
          onChange={(event) => update('prompt', event.target.value)}
        />
      </Field>
      <Field label="تنبيه منهجي (يظهر للطالب في بطاقة الإجابة النموذجية)">
        <textarea
          className={`${inputClass} min-h-16`}
          value={text(values, 'methodologyTip')}
          onChange={(event) => update('methodologyTip', event.target.value || null)}
          placeholder="مثال: استخرج الحكم بلفظ (تحريم/وجوب...) ثم عيّن محل الشاهد ولا تنسَ وجه الاستدلال."
        />
      </Field>
      <datalist id="approved-command-verbs">
        {COMMAND_VERB_PROFILES.map((profile) => (
          <option key={profile.verb} value={profile.verb} />
        ))}
      </datalist>
      <fieldset className="space-y-3">
        <legend className="text-[15px] font-semibold">
          الأسئلة الفرعية ونماذج الإجابة (تُعرض معاً بمساحة كتابة موحّدة للطالب)
        </legend>
        {subs.map((sub, index) => (
          <div
            key={sub.uid ?? `sub-${sub.position}-${sub.label}`}
            className="space-y-2 rounded-control border-2 border-border p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold text-muted">السؤال {index + 1}</span>
              <button
                type="button"
                className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-danger underline"
                onClick={() =>
                  update(
                    'subQuestions',
                    subs.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
              >
                إزالة
              </button>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <input
                className={inputClass}
                placeholder="الرمز"
                value={sub.label}
                onChange={(event) => updateSub(index, { label: event.target.value })}
              />
              <input
                className={inputClass}
                list="approved-command-verbs"
                placeholder="فعل الأمر (استخرج، علّل...)"
                value={sub.commandVerb ?? ''}
                onChange={(event) => updateSub(index, { commandVerb: event.target.value || null })}
              />
              <input
                className={inputClass}
                placeholder="معايير التحقق (مفصولة بفاصلة)"
                value={(sub.criteria ?? []).join(', ')}
                onChange={(event) =>
                  updateSub(index, {
                    criteria: event.target.value
                      .split(/[,،]/)
                      .map((item) => item.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>
            <PartConcepts
              ids={sub.nodeIds ?? []}
              change={(nodeIds) => updateSub(index, { nodeIds })}
            />
            <textarea
              className={`${inputClass} min-h-16`}
              placeholder="نص السؤال"
              value={sub.prompt}
              onChange={(event) => updateSub(index, { prompt: event.target.value })}
            />
            <textarea
              className={`${inputClass} min-h-24`}
              placeholder="نموذج الإجابة (سري)"
              value={sub.modelAnswer}
              onChange={(event) => updateSub(index, { modelAnswer: event.target.value })}
            />
          </div>
        ))}
        <Button
          tone="secondary"
          size="sm"
          onClick={() =>
            update('subQuestions', [
              ...subs,
              {
                uid: crypto.randomUUID(),
                label: String(subs.length + 1),
                prompt: '',
                commandVerb: null,
                modelAnswer: '',
                criteria: [],
                position: subs.length,
              },
            ])
          }
        >
          إضافة سؤال فرعي
        </Button>
      </fieldset>
      <PositionStatus values={values} update={update} />
    </div>
  )
}
