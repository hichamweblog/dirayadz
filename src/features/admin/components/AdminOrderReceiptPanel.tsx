import { Alert, Badge } from '#/components/ui/primitives'
import { formatFraudFlagAr } from '#/features/billing/logic/receipt'
import { formatArabicDate } from '#/lib/dates'

export type AdminReceiptView = {
  order_id: string
  receipt_path: string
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
  receiptUrl,
  userRejectedCount,
  reconciled,
  onToggleReconciled,
}: {
  method: 'ccp' | 'baridimob'
  status: string
  amountDzd: number
  receipt: AdminReceiptView | null
  receiptUrl: string | null
  userRejectedCount: number
  reconciled: boolean
  onToggleReconciled: (checked: boolean) => void
}) {
  if (!receipt && userRejectedCount === 0) return null

  const formattedFlags = (receipt?.effectiveFlags ?? []).map(formatFraudFlagAr)
  const hasHighRisk = formattedFlags.some((item) => item.severity === 'high')

  return (
    <div className="space-y-2 rounded-[8px] border border-border bg-surface-soft p-3 text-[15px]">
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
          {receiptUrl ? (
            <a
              href={receiptUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-link underline"
            >
              عرض الوصل (رابط مؤقت)
            </a>
          ) : (
            <span className="text-danger">تعذّر إنشاء رابط الوصل</span>
          )}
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
        <label className="flex min-h-12 cursor-pointer items-start gap-2 rounded-[8px] bg-surface p-2.5 text-[15px] font-semibold text-text">
          <input
            type="checkbox"
            checked={reconciled}
            onChange={(event) => onToggleReconciled(event.target.checked)}
            className="mt-1 h-5 w-5 accent-[#315787]"
          />
          <span>
            تحقّقت من وصول المبلغ (<bdi dir="ltr">{amountDzd} دج</bdi>) ومطابقة رقم العملية في كشف
            حساب بريدي موب / <bdi dir="ltr">CCP</bdi> قبل التفعيل.
          </span>
        </label>
      ) : null}
    </div>
  )
}
