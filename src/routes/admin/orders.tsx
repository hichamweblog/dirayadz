import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { AdminOrderReceiptPanel } from '#/features/admin/components/AdminOrderReceiptPanel'
import {
  approvePaymentOrderFn,
  confirmCodDeliveryFn,
  confirmCodReturnFn,
  exportCodCsvFn,
  listOrdersFn,
  rejectPaymentOrderFn,
  reserveCodVoucherFn,
} from '#/features/admin/server/orders.fns'
import { ORDER_STATUS_LABELS, SHIPMENT_STATUS_LABELS } from '#/features/billing/logic/order'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/admin/orders')({
  loader: () => listOrdersFn(),
  component: AdminOrdersPage,
})

function AdminOrdersPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [issuedCode, setIssuedCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [selectedVoucherByOrder, setSelectedVoucherByOrder] = useState<Record<string, string>>({})
  const [reconciledByOrder, setReconciledByOrder] = useState<Record<string, boolean>>({})

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function run(orderId: string, action: () => Promise<{ ok: boolean; message?: string }>) {
    setBusy(orderId)
    setError(null)
    const response = await action()
    setBusy(null)
    if (!response.ok) {
      setError(response.message ?? 'فشلت العملية')
      return
    }
    await router.invalidate()
  }

  async function exportCsv() {
    setBusy('csv')
    setError(null)
    const response = await exportCodCsvFn()
    setBusy(null)
    if (!response.ok) {
      setError(response.message)
      return
    }
    const blob = new Blob([`\uFEFF${response.data.csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `diraya-cod-shipments-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const availableVouchers = result.data.availablePrintedVouchers

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {issuedCode ? (
        <Alert tone="success" title="تم توليد كود الاشتراك">
          <p className="text-[16px]">
            الكود المرتبط بالطلب:{' '}
            <bdi dir="ltr" className="font-mono text-[18px] font-bold">
              {issuedCode}
            </bdi>
          </p>
          <p className="mt-1 text-[15px] text-muted">
            الكود مخزّن مشفّراً؛ ويستطيع الطالب التفعيل بزر مباشر داخل حسابه.
          </p>
          <button
            type="button"
            className="mt-2 inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-link underline"
            onClick={() => setIssuedCode(null)}
          >
            إخفاء
          </button>
        </Alert>
      ) : null}

      <Card>
        <SectionTitle
          title="الطلبات"
          hint="الموافقة على CCP/BaridiMob تولّد كوداً فريداً؛ الدفع عند الاستلام يتطلب حجز كود ثم تأكيد التسليم."
          action={
            <Button
              size="sm"
              tone="secondary"
              disabled={busy === 'csv'}
              onClick={() => void exportCsv()}
            >
              {busy === 'csv' ? 'جارٍ التصدير…' : 'تصدير CSV لشركة التوصيل'}
            </Button>
          }
        />
        <ul className="divide-y divide-border">
          {result.data.orders.map((order) => {
            const shipment = order.shipment
            const isCodActive =
              order.payment_method === 'cod' &&
              order.status !== 'rejected' &&
              order.status !== 'cancelled' &&
              shipment?.status !== 'delivered' &&
              shipment?.status !== 'returned'
            const chosenVoucherId = selectedVoucherByOrder[order.id] ?? ''

            return (
              <li key={order.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <bdi dir="ltr" className="font-mono text-[16px] font-bold">
                    {order.reference}
                  </bdi>
                  <Badge
                    tone={
                      order.status === 'approved'
                        ? 'success'
                        : order.status === 'pending_review'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </Badge>
                  {order.voucherStatus ? (
                    <Badge tone="info">الكود: {order.voucherStatus}</Badge>
                  ) : null}
                  <span className="text-[15px] text-muted">
                    {order.email ?? '—'} · {order.amount_dzd + order.delivery_fee_dzd} دج
                  </span>
                  <span className="text-[15px] text-muted">
                    {formatArabicDate(order.created_at)}
                  </span>
                </div>

                {order.payment_method === 'ccp' || order.payment_method === 'baridimob' ? (
                  <AdminOrderReceiptPanel
                    method={order.payment_method}
                    status={order.status}
                    amountDzd={order.amount_dzd}
                    receipt={order.receipt}
                    receiptUrl={order.receiptUrl}
                    userRejectedCount={order.userRejectedCount}
                    reconciled={Boolean(reconciledByOrder[order.id])}
                    onToggleReconciled={(checked) =>
                      setReconciledByOrder((current) => ({ ...current, [order.id]: checked }))
                    }
                  />
                ) : null}

                {shipment ? (
                  <p className="text-[15px] text-muted">
                    توصيل: {shipment.full_name} · <bdi dir="ltr">{shipment.phone}</bdi> ·{' '}
                    {shipment.wilaya} / {shipment.commune} ·{' '}
                    {shipment.delivery_type === 'home' ? 'للمنزل' : 'مكتب التوصيل'} · الحالة:{' '}
                    {SHIPMENT_STATUS_LABELS[shipment.status] ?? shipment.status}
                  </p>
                ) : null}

                {order.rejection_reason ? (
                  <p className="text-[15px] text-danger">سبب الرفض: {order.rejection_reason}</p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {order.payment_method !== 'cod' && order.status === 'pending_review' ? (
                    <>
                      <Button
                        size="sm"
                        disabled={busy === order.id || !reconciledByOrder[order.id]}
                        onClick={() =>
                          void (async () => {
                            setBusy(order.id)
                            setError(null)
                            const response = await approvePaymentOrderFn({
                              data: { orderId: order.id, confirmedReconciled: true },
                            })
                            setBusy(null)
                            if (!response.ok) {
                              setError(response.message)
                              return
                            }
                            setIssuedCode(response.data.code)
                            await router.invalidate()
                          })()
                        }
                      >
                        موافقة وتوليد كود
                      </Button>
                      <Button
                        size="sm"
                        tone="secondary"
                        disabled={busy === order.id}
                        onClick={() => {
                          const reason = window.prompt('سبب الرفض (سيظهر للطالب):')
                          if (!reason) return
                          void run(order.id, () =>
                            rejectPaymentOrderFn({ data: { orderId: order.id, reason } }),
                          )
                        }}
                      >
                        رفض
                      </Button>
                    </>
                  ) : null}

                  {isCodActive ? (
                    <>
                      {!order.voucherStatus ? (
                        <>
                          <select
                            aria-label="اختر كوداً مطبوعاً"
                            className={`${inputClass} min-h-12 max-w-[260px] text-[15px]`}
                            value={chosenVoucherId}
                            onChange={(event) =>
                              setSelectedVoucherByOrder((current) => ({
                                ...current,
                                [order.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">اختر كوداً مطبوعاً...</option>
                            {availableVouchers.map((voucher) => (
                              <option key={voucher.id} value={voucher.id}>
                                {voucher.id.slice(0, 8)}…
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            tone="secondary"
                            disabled={!chosenVoucherId || busy === order.id}
                            onClick={() =>
                              void run(order.id, () =>
                                reserveCodVoucherFn({
                                  data: { orderId: order.id, voucherId: chosenVoucherId },
                                }),
                              )
                            }
                          >
                            حجز كود للشحنة
                          </Button>
                        </>
                      ) : null}
                      {order.voucherStatus === 'reserved' ? (
                        <Button
                          size="sm"
                          disabled={busy === order.id}
                          onClick={() =>
                            void run(order.id, () =>
                              confirmCodDeliveryFn({ data: { orderId: order.id } }),
                            )
                          }
                        >
                          تأكيد التسليم وتفعيل الكود
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        tone="danger"
                        disabled={busy === order.id}
                        onClick={() => {
                          const reason = window.prompt('سبب الإرجاع:')
                          if (!reason) return
                          void run(order.id, () =>
                            confirmCodReturnFn({ data: { orderId: order.id, reason } }),
                          )
                        }}
                      >
                        تأكيد الإرجاع وإبطال الكود
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            )
          })}
          {result.data.orders.length === 0 ? (
            <li className="py-4 text-[15px] text-muted">لا توجد طلبات بعد.</li>
          ) : null}
        </ul>
      </Card>
    </div>
  )
}
