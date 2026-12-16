import { useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import {
  type BrandSettings,
  DEFAULT_METHODOLOGY_FRAMEWORKS,
  type MethodologyFramework,
} from '../logic/settings'
import { updateBrandSettingsFn, updateMethodologyFrameworksFn } from '../server/settings.fns'

type SubmitHandler = (action: () => Promise<{ ok: boolean; message?: string }>) => Promise<void>

export function BrandSettingsCard({
  brand,
  busy,
  onSubmit,
}: {
  brand: BrandSettings
  busy: boolean
  onSubmit: SubmitHandler
}) {
  const [form, setForm] = useState(brand)

  return (
    <Card className="space-y-3">
      <SectionTitle
        title="هوية المنصة والنصوص العامة"
        hint="تظهر في رأس الصفحة الرئيسية وتذييلها مع التزام نصوص المقرّر كما هي."
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="الوصف أسفل الشعار">
          <input
            className={inputClass}
            value={form.subtitleAr}
            onChange={(event) => setForm({ ...form, subtitleAr: event.target.value })}
          />
        </Field>
        <Field label="الوسم العلوي للواجهة">
          <input
            className={inputClass}
            value={form.heroEyebrowAr}
            onChange={(event) => setForm({ ...form, heroEyebrowAr: event.target.value })}
          />
        </Field>
        <Field label="عبارة الوعد (السطر الأول)">
          <input
            className={inputClass}
            value={form.promiseLeadAr}
            onChange={(event) => setForm({ ...form, promiseLeadAr: event.target.value })}
          />
        </Field>
        <Field label="عبارة الوعد (السطر البارز)">
          <input
            className={inputClass}
            value={form.promiseHighlightAr}
            onChange={(event) => setForm({ ...form, promiseHighlightAr: event.target.value })}
          />
        </Field>
        <Field label="شعار المنهج">
          <input
            className={inputClass}
            value={form.methodTaglineAr}
            onChange={(event) => setForm({ ...form, methodTaglineAr: event.target.value })}
          />
        </Field>
      </div>
      <Field label="نص التذييل">
        <textarea
          className={`${inputClass} min-h-20`}
          value={form.footerNoteAr}
          onChange={(event) => setForm({ ...form, footerNoteAr: event.target.value })}
        />
      </Field>
      <Button
        disabled={busy}
        onClick={() => void onSubmit(() => updateBrandSettingsFn({ data: form }))}
      >
        حفظ بيانات الهوية
      </Button>
    </Card>
  )
}

export function MethodologyFrameworksCard({
  frameworks,
  busy,
  onSubmit,
}: {
  frameworks: MethodologyFramework[]
  busy: boolean
  onSubmit: SubmitHandler
}) {
  const [items, setItems] = useState<MethodologyFramework[]>(
    frameworks.length ? frameworks : DEFAULT_METHODOLOGY_FRAMEWORKS,
  )
  const [newVerb, setNewVerb] = useState('')

  function addVerb() {
    const verb = newVerb.trim()
    if (verb.length < 2) return
    const id = `fw-${Date.now()}`
    setItems([
      ...items,
      {
        id,
        command_verb: verb,
        approved: false,
        steps: ['حدّد المطلوب من السؤال بدقة.', 'نظّم الإجابة وفق عناصر الدرس والشاهد.'],
      },
    ])
    setNewVerb('')
  }

  return (
    <Card className="space-y-4">
      <SectionTitle
        title="أُطر المنهجية المعتمدة"
        hint="تُعرض للطالب فقط القوالب المعتمدة حسب فعل الأمر؛ لا تتضمن مادةً دينيةً مخترعة."
      />
      {frameworks.length === 0 ? (
        <Alert tone="warning" title="القائمة في قاعدة البيانات فارغة حالياً">
          تظهر أدناه القوالب المنهجية المقترحة لتعديلها واعتماد ما تراه مناسباً قبل الحفظ.
        </Alert>
      ) : null}

      <div className="space-y-3">
        {items.map((framework, index) => (
          <div
            key={framework.id}
            className="space-y-2 rounded-field border-2 border-border-soft bg-surface p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="rounded-control border border-border bg-surface-soft px-3 py-1 font-bold">
                  {framework.command_verb}
                </span>
                <label className="flex min-h-12 items-center gap-2 text-[15px]">
                  <input
                    type="checkbox"
                    checked={framework.approved}
                    onChange={(event) => {
                      const next = [...items]
                      next[index] = { ...framework, approved: event.target.checked }
                      setItems(next)
                    }}
                    className="h-5 w-5"
                  />
                  معتمد للطالب
                </label>
              </div>
              <Button
                type="button"
                tone="secondary"
                onClick={() => setItems(items.filter((entry) => entry.id !== framework.id))}
              >
                حذف
              </Button>
            </div>
            <Field label={`خطوات «${framework.command_verb}» (سطر لكل خطوة)`}>
              <textarea
                className={`${inputClass} min-h-24 text-[15px]`}
                value={framework.steps.join('\n')}
                onChange={(event) => {
                  const steps = event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean)
                  const next = [...items]
                  next[index] = { ...framework, steps: steps.length ? steps : [''] }
                  setItems(next)
                }}
              />
            </Field>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="إضافة فعل أمر جديد">
          <input
            className={inputClass}
            placeholder="مثال: وظّف"
            value={newVerb}
            onChange={(event) => setNewVerb(event.target.value)}
          />
        </Field>
        <Button type="button" tone="secondary" onClick={addVerb}>
          إضافة فعل
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            void onSubmit(() =>
              updateMethodologyFrameworksFn({
                data: {
                  frameworks: items.map((item) => ({
                    ...item,
                    steps: item.steps.map((s) => s.trim()).filter((s) => s.length >= 2),
                  })),
                },
              }),
            )
          }
        >
          حفظ أُطر المنهجية
        </Button>
      </div>
    </Card>
  )
}
