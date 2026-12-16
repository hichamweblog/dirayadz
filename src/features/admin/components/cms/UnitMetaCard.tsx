import { useContext } from 'react'
import { Button, Card, Field, inputClass } from '#/components/ui/primitives'
import { publishUnitDraftsFn, updateUnitMetaFn } from '#/features/admin/server/settings.fns'
import { DraftContext } from '../../hooks/use-editor-drafts'

export function UnitMetaCard({
  unit,
  busy,
  onStart,
  onResult,
}: {
  unit: {
    id: string
    title_ar: string
    subtitle_ar: string | null
    learning_objective?: string | null
    official_unit_numbers?: number[] | null
    is_free: boolean
    status: string
    position: number
    updated_at?: string | null
  }
  busy: boolean
  onStart: () => void
  onResult: (result: { ok: boolean; message?: string }, notice?: string) => Promise<void>
}) {
  const store = useContext(DraftContext)
  const original = {
    title: unit.title_ar,
    subtitle: unit.subtitle_ar ?? '',
    learningObjective: unit.learning_objective ?? '',
    officialNumbers: (unit.official_unit_numbers ?? []).join(', '),
    isFree: unit.is_free,
    status: unit.status as 'draft' | 'in_review' | 'published' | 'archived',
    position: unit.position,
  }
  const meta = { ...original, ...store?.drafts.get('meta') }
  const setMeta = (value: typeof original) => store?.write('meta', value)

  async function saveMeta() {
    onStart()
    const officialUnitNumbers = meta.officialNumbers
      .split(/[,،]/)
      .map((item) => Number.parseInt(item.trim(), 10))
      .filter((num) => !Number.isNaN(num) && num > 0)

    const result = await updateUnitMetaFn({
      data: {
        unitId: unit.id,
        title: meta.title,
        subtitle: meta.subtitle.trim() ? meta.subtitle : null,
        learningObjective: meta.learningObjective.trim() ? meta.learningObjective : null,
        officialUnitNumbers,
        isFree: meta.isFree,
        status: meta.status,
        position: meta.position,
        expectedUpdatedAt: store?.expectedUpdatedAt('meta') ?? unit.updated_at ?? null,
      },
    }).catch(() => ({ ok: false, message: 'تعذّر تأكيد الحفظ. راجع البيانات وأعد المحاولة.' }))
    if (result.ok) store?.write('meta')
    await onResult(result, 'تم تحديث بيانات الوحدة.')
  }

  async function publishAllDrafts() {
    if (
      !window.confirm(
        'سيتم نشر الوحدة وجميع المسودات المكتملة داخلها (باستثناء الأسئلة الناقصة). متابعة؟',
      )
    ) {
      return
    }
    onStart()
    const result = await publishUnitDraftsFn({ data: { unitId: unit.id } }).catch(() => ({
      ok: false as const,
      message: 'تعذّر تأكيد النشر. حدّث الصفحة وراجع حالة العناصر.',
    }))
    if (!result.ok) {
      await onResult(result)
      return
    }
    const { publishedCount, skippedPracticeCount, skippedExamCount } = result.data
    const skippedTotal = skippedPracticeCount + skippedExamCount
    const notice =
      skippedTotal > 0
        ? `تم نشر الوحدة و${publishedCount} عنصراً. تبقّى ${skippedTotal} سؤالاً كمسودة لاكتمال نموذج الإجابة.`
        : `تم نشر الوحدة وجميع المسودات (${publishedCount} عنصراً).`
    await onResult({ ok: true }, notice)
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-[20px]">بيانات الوحدة</h2>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={meta.title}
              onChange={(event) => setMeta({ ...meta, title: event.target.value })}
            />
          </Field>
          <Field label="العنوان الفرعي">
            <input
              className={inputClass}
              value={meta.subtitle}
              onChange={(event) => setMeta({ ...meta, subtitle: event.target.value })}
            />
          </Field>
          <Field label="الأرقام الوزارية (بفاصلة)">
            <input
              dir="ltr"
              className={inputClass}
              value={meta.officialNumbers}
              onChange={(event) => setMeta({ ...meta, officialNumbers: event.target.value })}
              placeholder="12, 13"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الحالة">
              <select
                className={inputClass}
                value={meta.status}
                onChange={(event) =>
                  setMeta({ ...meta, status: event.target.value as typeof meta.status })
                }
              >
                <option value="draft">مسودة</option>
                <option value="in_review">قيد المراجعة</option>
                <option value="published">منشورة</option>
                <option value="archived">مؤرشفة</option>
              </select>
            </Field>
            <Field label="الترتيب">
              <input
                type="number"
                className={inputClass}
                value={meta.position}
                onChange={(event) => setMeta({ ...meta, position: Number(event.target.value) })}
              />
            </Field>
          </div>
        </div>
        <Field label="هدف الوحدة">
          <textarea
            className={`${inputClass} min-h-20`}
            value={meta.learningObjective}
            onChange={(event) => setMeta({ ...meta, learningObjective: event.target.value })}
          />
        </Field>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            checked={meta.isFree}
            onChange={(event) => setMeta({ ...meta, isFree: event.target.checked })}
            className="h-5 w-5"
          />
          متاحة مجاناً بدون اشتراك
        </label>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void saveMeta()} disabled={busy}>
          حفظ بيانات الوحدة
        </Button>
        {store?.drafts.has('meta') && (
          <Button
            tone="ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm('تجاهل تعديلات بيانات الوحدة؟')) store.write('meta')
            }}
          >
            تجاهل التعديلات
          </Button>
        )}
        <Button
          tone="secondary"
          onClick={() => void publishAllDrafts()}
          disabled={busy || !!store?.drafts.size}
        >
          نشر الوحدة ومسوداتها
        </Button>
      </div>
    </Card>
  )
}
