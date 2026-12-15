import { useEffect, useState } from 'react'
import { Alert, Badge, Button } from '#/components/ui/primitives'
import { formatFraudFlagAr } from '#/features/billing/logic/receipt'
import { formatArabicDate } from '#/lib/dates'
import { openReceiptFn } from '../server/orders.fns'

export type AdminReceiptView = {
  order_id: string
  receipt_mime: string | null
  receipt_sha256: string | null
  receipt_bytes: number | null
  transaction_ref: string | null
  transaction_at: string | null
  fraud_flags: string[]
  effectiveFlags: string[]
  server_verified_at: string | null
  submitted_at: string
}

export function AdminOrderReceiptPanel({
  method,
  status,
  amountDzd,
  receipt,
  userRejectedCount,
  reconciled,
  onToggleReconciled,
}: {
  method: 'ccp' | 'baridimob'
  status: string
  amountDzd: number
  receipt: AdminReceiptView | null
  userRejectedCount: number
  reconciled: boolean
  onToggleReconciled: (checked: boolean) => void
}) {
  if (!receipt && userRejectedCount === 0) return null

  const formattedFlags = (receipt?.effectiveFlags ?? []).map(formatFraudFlagAr)
  const hasHighRisk = formattedFlags.some((item) => item.severity === 'high')

  return (
    <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-3 text-[15px]">
      {receipt ? (
        <div className="flex flex-wrap items-center gap-2 text-muted">
          <span>
            المرجع (<bdi dir="ltr">{method === 'baridimob' ? 'BaridiMob' : 'CCP'}</bdi>):{' '}
            {receipt.transaction_ref ? (
              <bdi dir="ltr" className="font-mono font-bold text-text">
                {receipt.transaction_ref}
              </bdi>
            ) : (
              'بدون مرجع'
            )}
          </span>
          {receipt.transaction_at ? (
            <span>· تاريخ العملية: {formatArabicDate(receipt.transaction_at)}</span>
          ) : null}
          {receipt.receipt_mime ? (
            <span>
              · النوع: <bdi dir="ltr">{receipt.receipt_mime}</bdi>
            </span>
          ) : null}
          {receipt.receipt_bytes ? (
            <span>· الحجم: {Math.round(receipt.receipt_bytes / 1024)} KB</span>
          ) : null}
          {receipt.receipt_sha256 ? (
            <span>
              · بصمة <bdi dir="ltr">SHA256</bdi>:{' '}
              <bdi dir="ltr" className="font-mono">
                {receipt.receipt_sha256.slice(0, 12)}
              </bdi>
            </span>
          ) : null}
          {receipt.server_verified_at ? (
            <Badge tone="success">مفحوص خادماً</Badge>
          ) : (
            <Badge tone="danger">غير مفحوص خادماً</Badge>
          )}
          <PrivateReceipt orderId={receipt.order_id} />
        </div>
      ) : null}

      {userRejectedCount > 0 ? (
        <Alert tone="warning">
          تنبيه: لدى هذا الحساب {userRejectedCount} طلب/طلبات مرفوضة سابقاً — دقّق في الكشف قبل
          القبول.
        </Alert>
      ) : null}

      {formattedFlags.length > 0 ? (
        <Alert
          tone={hasHighRisk ? 'danger' : 'warning'}
          title={hasHighRisk ? 'تحذير اشتباه تزوير أو تعديل على الوصل' : 'ملاحظات تدقيق الوصل'}
        >
          <ul className="list-disc space-y-1 ps-5 text-[15px]">
            {formattedFlags.map((item) => (
              <li key={item.label}>{item.label}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {status === 'pending_review' ? (
        <label className="flex min-h-12 cursor-pointer items-start gap-2 rounded-control border-2 border-border bg-surface p-2.5 text-[15px] font-semibold text-text">
          <input
            type="checkbox"
            checked={reconciled}
            onChange={(event) => onToggleReconciled(event.target.checked)}
            className="mt-1 h-5 w-5 accent-primary"
          />
          <span>
            تحقّقت من وصول المبلغ (<bdi dir="ltr">{amountDzd}</bdi> دج) ومطابقة رقم العملية في كشف
            حساب بريدي موب / <bdi dir="ltr">CCP</bdi> قبل التفعيل.
          </span>
        </label>
      ) : null}
    </div>
  )
}

function PrivateReceipt({ orderId }: { orderId: string }) {
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!link) return
    const timer = setTimeout(() => setLink(''), 110000)
    return () => clearTimeout(timer)
  }, [link])
  async function prepare() {
    setBusy(true)
    setError('')
    try {
      const result = await openReceiptFn({ data: { orderId } })
      if (result.ok) setLink(result.data.url)
      else setError(result.message)
    } catch {
      setError('تعذّر تحميل الوصل. تحقّق من اتصالك ثم أعد المحاولة.')
    } finally {
      setBusy(false)
    }
  }
  return link ? (
    <a
      href={link}
      className="inline-flex min-h-12 items-center text-link underline"
      rel="noreferrer"
      target="_blank"
    >
      عرض الوصل في تبويب جديد · رابط مؤقت
    </a>
  ) : (
    <>
      <Button tone="secondary" disabled={busy} onClick={() => void prepare()}>
        {busy ? 'جارٍ التحضير…' : 'تحضير رابط الوصل الخاص'}
      </Button>
      {error && <Alert tone="danger">{error}</Alert>}
    </>
  )
}
