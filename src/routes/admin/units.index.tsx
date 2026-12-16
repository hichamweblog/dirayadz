import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  inputClass,
  SectionTitle,
} from '#/components/ui/primitives'
import { createUnitFn, getAdminDashboardFn } from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin/units/')({
  loader: () => getAdminDashboardFn(),
  component: AdminUnitsPage,
})

function AdminUnitsPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({
    id: '',
    appNumber: 1,
    title: '',
    subtitle: '',
    officialNumbers: '',
    isFree: false,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!result.ok) {
    return <Alert tone="danger">{result.message}</Alert>
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const officialUnitNumbers = form.officialNumbers
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n > 0)

    const response = await createUnitFn({
      data: {
        id: form.id.trim().toUpperCase(),
        appNumber: form.appNumber,
        title: form.title,
        subtitle: form.subtitle.trim() || null,
        officialUnitNumbers,
        isFree: form.isFree,
      },
    })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    setShowCreate(false)
    setForm({ id: '', appNumber: 1, title: '', subtitle: '', officialNumbers: '', isFree: false })
    await router.invalidate()
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[26px]">المحتوى العلمي والأركان الأربعة</h1>
          <p className="mt-1 text-[16px] text-muted">
            تحرير الوحدات وفق قالب (افهم · احفظ · تدرب · أجب بمنهجية) مع فحص الجودة وحفظ نسخ قابلة
            للاسترجاع.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/coverage"
            className="inline-flex min-h-12 items-center rounded-control border-2 border-text bg-surface px-4 text-[16px] font-semibold text-text shadow-hard-sm transition hover:bg-surface-soft"
          >
            لوحة تغطية المحتوى
          </Link>
          <Button tone="secondary" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'إلغاء' : 'إنشاء وحدة جديدة'}
          </Button>
        </div>
      </header>

      {showCreate ? (
        <Card className="space-y-3">
          <SectionTitle title="وحدة جديدة" hint="تُنشأ كمسودة حتى مراجعتها ونشرها." />
          <form onSubmit={(event) => void handleCreate(event)} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="معرّف الوحدة" hint="مثال: U01 أو U19">
                <input
                  dir="ltr"
                  className={inputClass}
                  value={form.id}
                  onChange={(event) => setForm({ ...form, id: event.target.value })}
                  placeholder="U19"
                  required
                />
              </Field>
              <Field label="رقم التطبيق">
                <input
                  type="number"
                  min={1}
                  max={99}
                  className={inputClass}
                  value={form.appNumber}
                  onChange={(event) => setForm({ ...form, appNumber: Number(event.target.value) })}
                  required
                />
              </Field>
              <Field label="الأرقام الوزارية (بفاصلة)">
                <input
                  dir="ltr"
                  className={inputClass}
                  value={form.officialNumbers}
                  onChange={(event) => setForm({ ...form, officialNumbers: event.target.value })}
                  placeholder="12, 13"
                />
              </Field>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="عنوان الوحدة">
                <input
                  className={inputClass}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  required
                />
              </Field>
              <Field label="عنوان فرعي (اختياري)">
                <input
                  className={inputClass}
                  value={form.subtitle}
                  onChange={(event) => setForm({ ...form, subtitle: event.target.value })}
                />
              </Field>
            </div>
            <label className="flex min-h-12 items-center gap-3 text-[16px]">
              <input
                type="checkbox"
                checked={form.isFree}
                onChange={(event) => setForm({ ...form, isFree: event.target.checked })}
                className="h-5 w-5"
              />
              وحدة مجانية بدون اشتراك
            </label>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Button type="submit" disabled={busy || !form.id.trim() || !form.title.trim()}>
              {busy ? 'جارٍ الإنشاء…' : 'إنشاء الوحدة'}
            </Button>
          </form>
        </Card>
      ) : null}

      <Card>
        <SectionTitle title="الوحدات" hint="كل حفظ يحرّر المحتوى فوراً ويكتب نسخة سابقة." />
        <ul className="divide-y divide-border-soft">
          {result.data.units.map((unit) => {
            const officialNums = unit.official_unit_numbers ?? []
            return (
              <li key={unit.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-[17px] font-semibold">
                    <span className="tabular text-muted">
                      {String(unit.app_number).padStart(2, '0')}
                    </span>{' '}
                    {unit.title_ar}
                  </p>
                  <p className="text-[15px] text-muted">
                    <bdi dir="ltr">{unit.id}</bdi>
                    {officialNums.length > 0 ? (
                      <span> · الوحدات الوزارية: {officialNums.join('، ')}</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unit.video_url ? <Badge tone="info">فيديو</Badge> : null}
                  {unit.is_free ? <Badge tone="success">مجانية</Badge> : <Badge>مدفوعة</Badge>}
                  <Badge tone={unit.status === 'published' ? 'info' : 'warning'}>
                    {unit.status === 'published'
                      ? 'منشورة'
                      : unit.status === 'draft'
                        ? 'مسودة'
                        : 'مؤرشفة'}
                  </Badge>
                  <Link
                    to="/admin/units/$unitId"
                    params={{ unitId: unit.id }}
                    className="inline-flex min-h-12 items-center rounded-control border-2 border-text bg-surface px-3 text-[15px] font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
                  >
                    تحرير المحتوى
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
