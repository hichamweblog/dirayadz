import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, Field, inputClass } from '#/components/ui/primitives'
import { updateMyReviewSettingsFn } from '#/features/learning/server/review.fns'
import {
  MAX_DAILY_MAX_CARDS,
  MAX_DAILY_NEW_CARDS,
  MIN_DAILY_MAX_CARDS,
  MIN_DAILY_NEW_CARDS,
  REVIEW_PRESETS,
  type ReviewPresetKey,
} from '#/lib/fsrs/policy'

export function ReviewSettingsCard({
  initialDailyNew,
  initialDailyMax,
  onSaved,
  initiallyOpen = false,
}: {
  initialDailyNew: number
  initialDailyMax: number
  onSaved?: () => void
  initiallyOpen?: boolean
}) {
  const router = useRouter()
  const [dailyNew, setDailyNew] = useState(initialDailyNew)
  const [dailyMax, setDailyMax] = useState(Math.max(initialDailyMax, initialDailyNew))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function saveLimits(nextNew: number, nextMax: number) {
    setSaving(true)
    setError(null)
    setNotice(null)
    const clampedNew = Math.min(
      Math.max(Math.trunc(nextNew), MIN_DAILY_NEW_CARDS),
      MAX_DAILY_NEW_CARDS,
    )
    const clampedMax = Math.max(
      Math.min(Math.max(Math.trunc(nextMax), MIN_DAILY_MAX_CARDS), MAX_DAILY_MAX_CARDS),
      clampedNew,
    )
    setDailyNew(clampedNew)
    setDailyMax(clampedMax)
    try {
      const response = await updateMyReviewSettingsFn({
        data: { dailyNew: clampedNew, dailyMax: clampedMax },
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setNotice('تم حفظ وتيرتك اليومية للتكرار المتباعد وتحديث قائمة المراجعة.')
      await router.invalidate()
      onSaved?.()
    } catch {
      setError('تعذّر حفظ الإعدادات الآن. تحقق من الاتصال وأعد المحاولة.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="border-border">
      <details open={initiallyOpen || undefined}>
        <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-3">
          <span>
            <span className="block font-heading text-lg font-extrabold text-primary">
              إعدادات التكرار المتباعد (المراجعة العامة)
            </span>
            <span className="block text-[15px] text-muted">
              اختر وتيرة جاهزة أو افتح التخصيص المتقدم.
            </span>
          </span>
          <Badge tone="info">
            الحالي: {dailyNew} جديدة / {dailyMax} إجمالي
          </Badge>
        </summary>

        <div className="space-y-4 pt-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(REVIEW_PRESETS) as ReviewPresetKey[]).map((key) => {
              const preset = REVIEW_PRESETS[key]
              const active = dailyNew === preset.dailyNew && dailyMax === preset.dailyMax
              return (
                <button
                  key={key}
                  type="button"
                  disabled={saving}
                  aria-pressed={active}
                  onClick={() => {
                    setDailyNew(preset.dailyNew)
                    setDailyMax(preset.dailyMax)
                  }}
                  className={`min-h-14 rounded-control border-2 px-3 py-2.5 text-start transition ${
                    active
                      ? 'border-text bg-surface-soft text-primary shadow-hard-sm'
                      : 'border-border bg-surface text-text hover:border-text'
                  }`}
                >
                  <span className="block font-heading text-[16px] font-bold">{preset.label}</span>
                  <span className="block text-[14px] text-muted">{preset.hint}</span>
                </button>
              )
            })}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              void saveLimits(dailyNew, dailyMax)
            }}
            className="space-y-3"
          >
            <details>
              <summary className="min-h-12 cursor-pointer py-3 font-semibold text-link">
                تخصيص متقدم للأعداد
              </summary>
              <div className="grid gap-3 pb-3 sm:grid-cols-2">
                <Field label={`بطاقات جديدة يوميًا (${MIN_DAILY_NEW_CARDS}–${MAX_DAILY_NEW_CARDS})`}>
                  <input
                    type="number"
                    min={MIN_DAILY_NEW_CARDS}
                    max={MAX_DAILY_NEW_CARDS}
                    value={dailyNew}
                    disabled={saving}
                    onChange={(event) => {
                      const val = Number(event.target.value)
                      if (Number.isFinite(val)) setDailyNew(val)
                    }}
                    className={inputClass}
                  />
                </Field>
                <Field label={`الحد الأقصى للجلسة (${MIN_DAILY_MAX_CARDS}–${MAX_DAILY_MAX_CARDS})`}>
                  <input
                    type="number"
                    min={Math.max(MIN_DAILY_MAX_CARDS, dailyNew)}
                    max={MAX_DAILY_MAX_CARDS}
                    value={dailyMax}
                    disabled={saving}
                    onChange={(event) => {
                      const val = Number(event.target.value)
                      if (Number.isFinite(val)) setDailyMax(val)
                    }}
                    className={inputClass}
                  />
                </Field>
              </div>
            </details>
            <Button type="submit" disabled={saving}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ إعدادات المراجعة'}
            </Button>
          </form>

          {error ? <Alert tone="danger">{error}</Alert> : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}
        </div>
      </details>
    </Card>
  )
}
