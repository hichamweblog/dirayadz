import { createFileRoute, useRouter } from '@tanstack/react-router'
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
import {
  createVoucherBatchFn,
  listVouchersFn,
  lookupVoucherFn,
} from '#/features/admin/server/orders.fns'
import { formatArabicDateTime } from '#/lib/dates'

export const Route = createFileRoute('/admin/vouchers')({
  loader: () => listVouchersFn({ data: {} }),
  component: AdminVouchersPage,
})

const STATUS_LABELS: Record<string, string> = {
  available: 'متاح',
  reserved: 'محجوز',
  active: 'نشط',
  redeemed: 'مستعمل',
  revoked: 'ملغى',
}

type LookedUpVoucher = {
  id: string
  status: string
  batchLabel: string | null
  batchPurpose: string | null
  orderReference: string | null
  orderMethod: string | null
  purchasedByEmail: string | null
  redeemedByEmail: string | null
  redeemed_at: string | null
  reserved_at: string | null
  revoked_at: string | null
  revoke_reason: string | null
  created_at: string
}

function AdminVouchersPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [label, setLabel] = useState('')
  const [purpose, setPurpose] = useState('')
  const [quantity, setQuantity] = useState(10)
  const [printed, setPrinted] = useState(true)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [searchCode, setSearchCode] = useState('')
  const [lookupResult, setLookupResult] = useState<
    { found: false } | { found: true; voucher: LookedUpVoucher } | null
  >(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function createBatch() {
    setBusy(true)
    setError(null)
    const response = await createVoucherBatchFn({ data: { label, purpose, quantity, printed } })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    setCodes(response.data.codes)
    await router.invalidate()
  }

  async function lookupCode(event: React.FormEvent) {
    event.preventDefault()
    if (searchCode.trim().length < 8) return
    setBusy(true)
    setError(null)
    const response = await lookupVoucherFn({ data: { code: searchCode.trim() } })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    setLookupResult(response.data)
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card className="space-y-3">
        <SectionTitle
          title="البحث عن كود"
          hint="التحقق عبر التجزئة HMAC دون كشف الأكواد المخزّنة."
        />
        <search>
          <form
            onSubmit={(event) => void lookupCode(event)}
            className="flex flex-wrap items-end gap-2"
          >
            <Field label="الكود">
              <input
                dir="ltr"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className={inputClass}
                placeholder="DRY-XXXX-XXXX-XXXX"
                value={searchCode}
                onChange={(event) => setSearchCode(event.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy || searchCode.trim().length < 8}>
              {busy ? 'جارٍ البحث…' : 'فحص الكود'}
            </Button>
          </form>
        </search>

        {lookupResult ? (
          lookupResult.found ? (
            <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-4 text-[15px]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">
                  {STATUS_LABELS[lookupResult.voucher.status] ?? lookupResult.voucher.status}
                </Badge>
                <bdi dir="ltr" className="font-mono text-muted">
                  {lookupResult.voucher.id}
                </bdi>
              </div>
              {lookupResult.voucher.batchLabel ? (
                <p>
                  الدفعة: {lookupResult.voucher.batchLabel} ({lookupResult.voucher.batchPurpose})
                </p>
              ) : null}
              {lookupResult.voucher.orderReference ? (
                <p>
                  الطلب: <bdi dir="ltr">{lookupResult.voucher.orderReference}</bdi> (
                  {lookupResult.voucher.orderMethod})
                </p>
              ) : null}
              {lookupResult.voucher.purchasedByEmail ? (
                <p>
                  المشتري: <bdi dir="ltr">{lookupResult.voucher.purchasedByEmail}</bdi>
                </p>
              ) : null}
              {lookupResult.voucher.redeemedByEmail ? (
                <p>
                  المستفيد: <bdi dir="ltr">{lookupResult.voucher.redeemedByEmail}</bdi> ·{' '}
                  {lookupResult.voucher.redeemed_at
                    ? formatArabicDateTime(lookupResult.voucher.redeemed_at)
                    : ''}
                </p>
              ) : null}
              {lookupResult.voucher.revoke_reason ? (
                <p className="text-danger">سبب الإبطال: {lookupResult.voucher.revoke_reason}</p>
              ) : null}
            </div>
          ) : (
            <Alert tone="warning">لم يُعثر على كود مطابق لهذا الإدخال.</Alert>
          )
        ) : null}
      </Card>

      <Card className="space-y-3">
        <SectionTitle
          title="دفعة أكواد جديدة"
          hint="تُعرض الأكواد مرة واحدة للطباعة، ويُخزَّن التجزئة والتشفير فقط."
        />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="اسم الدفعة">
            <input
              className={inputClass}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </Field>
          <Field label="الغرض">
            <input
              className={inputClass}
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
            />
          </Field>
          <Field label="العدد (1–200)">
            <input
              type="number"
              min={1}
              max={200}
              className={inputClass}
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
            />
          </Field>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            checked={printed}
            onChange={(event) => setPrinted(event.target.checked)}
            className="h-5 w-5"
          />
          بطاقات مطبوعة مسبقاً (للتوصيل عند الدفع)
        </label>
        <Button
          onClick={() => void createBatch()}
          disabled={busy || label.trim().length < 2 || purpose.trim().length < 2}
        >
          {busy ? 'جارٍ التوليد…' : 'توليد الدفعة'}
        </Button>

        {codes ? (
          <div className="space-y-2">
            <p className="text-[15px] font-semibold">أكواد الدفعة (تُعرض مرة واحدة)</p>
            <textarea
              readOnly
              dir="ltr"
              className={`${inputClass} min-h-40 font-mono`}
              value={codes.join('\n')}
            />
            <Button
              tone="secondary"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(codes.join('\n'))
              }}
            >
              نسخ الأكواد
            </Button>
          </div>
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="المخزون" hint="أحدث 200 كود." />
        <ul className="divide-y divide-border-soft">
          {result.data.vouchers.map((voucher) => (
            <li
              key={voucher.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]"
            >
              <bdi dir="ltr" className="font-mono text-[15px] text-muted">
                {voucher.id.slice(0, 8)}…
              </bdi>
              <span className="flex items-center gap-2">
                <Badge
                  tone={
                    voucher.status === 'available'
                      ? 'info'
                      : voucher.status === 'redeemed'
                        ? 'success'
                        : 'warning'
                  }
                >
                  {STATUS_LABELS[voucher.status] ?? voucher.status}
                </Badge>
                {voucher.redeemed_at ? (
                  <span className="text-[15px] text-muted">
                    {formatArabicDateTime(voucher.redeemed_at)}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
          {result.data.vouchers.length === 0 ? (
            <li className="py-3 text-[15px] text-muted">لا توجد أكواد.</li>
          ) : null}
        </ul>
      </Card>

      <Card>
        <SectionTitle title="الدفعات" />
        <ul className="divide-y divide-border-soft">
          {result.data.batches.map((batch) => (
            <li
              key={batch.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]"
            >
              <span>
                {batch.label} — <span className="text-muted">{batch.purpose}</span>
              </span>
              <span className="text-muted tabular">{batch.quantity} كود</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
