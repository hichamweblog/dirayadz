import { useState } from 'react'
import { Button, Card, Field, inputClass } from '#/components/ui/primitives'
import { updateUnitMetaFn } from '#/features/admin/server/settings.fns'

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
    is_free: boolean
    status: string
    position: number
  }
  busy: boolean
  onStart: () => void
  onResult: (result: { ok: boolean; message?: string }, notice?: string) => Promise<void>
}) {
  const [meta, setMeta] = useState({
    title: unit.title_ar,
    subtitle: unit.subtitle_ar ?? '',
    isFree: unit.is_free,
    status: unit.status as 'draft' | 'published' | 'archived',
    position: unit.position,
  })

  async function saveMeta() {
    onStart()
    const result = await updateUnitMetaFn({
      data: {
        unitId: unit.id,
        title: meta.title,
        subtitle: meta.subtitle.trim() ? meta.subtitle : null,
        isFree: meta.isFree,
        status: meta.status,
        position: meta.position,
      },
    })
    await onResult(result, 'تم تحديث بيانات الوحدة.')
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-[20px]">بيانات الوحدة</h2>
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
        <Field label="الحالة">
          <select
            className={inputClass}
            value={meta.status}
            onChange={(event) =>
              setMeta({ ...meta, status: event.target.value as typeof meta.status })
            }
          >
            <option value="draft">مسودة</option>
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
      <label className="flex min-h-12 items-center gap-3 text-[16px]">
        <input
          type="checkbox"
          checked={meta.isFree}
          onChange={(event) => setMeta({ ...meta, isFree: event.target.checked })}
          className="h-5 w-5"
        />
        متاحة مجاناً بدون اشتراك
      </label>
      <Button onClick={() => void saveMeta()} disabled={busy}>
        حفظ بيانات الوحدة
      </Button>
    </Card>
  )
}
