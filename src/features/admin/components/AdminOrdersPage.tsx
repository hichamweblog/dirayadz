import { getRouteApi, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { AdminOrderReceiptPanel } from '#/features/admin/components/AdminOrderReceiptPanel'
import {
  approvePaymentOrderFn,
  confirmCodDeliveryFn,
  confirmCodReturnFn,
  exportCodCsvFn,
  rejectPaymentOrderFn,
  reserveCodVoucherFn,
} from '#/features/admin/server/orders.fns'
import { ORDER_STATUS_LABELS, SHIPMENT_STATUS_LABELS } from '#/features/billing/logic/order'
import { formatArabicDate } from '#/lib/dates'
import { orderFilters } from '../logic/queues'
import { OrderDialog } from './OrderDialog'
import { Pagination } from './Pagination'

const Route = getRouteApi('/admin/orders')
type Orders = Extract<
  Awaited<ReturnType<typeof import('../server/orders.fns').listOrdersFn>>,
  { ok: true }
>['data']

export function AdminOrdersPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const filters = Route.useSearch()
  const navigate = Route.useNavigate()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function run(orderId: string, action: () => Promise<{ ok: boolean; message?: string }>) {
    setBusy(orderId)
    setNotice('')
    setError(null)
    try {
      const response = await action()
      if (!response.ok) {
        setError(response.message ?? 'فشلت العملية')
        return
      }
      const order = result.ok ? result.data.orders.find((o) => o.id === orderId) : null
      setNotice(`تم تحديث الطلب ${order?.reference ?? ''}.`)
      await router.invalidate()
    } catch {
      setError('تعذّر تأكيد النتيجة. حدّث الطلبات قبل إعادة المحاولة.')
    } finally {
      setBusy(null)
    }
  }

  async function exportCsv() {
    setBusy('csv')
    setError(null)
    try {
      const response = await exportCodCsvFn()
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
    } catch {
      setError('تعذّر تصدير الشحنات.')
    } finally {
      setBusy(null)
    }
  }

  const availableVouchers = result.data.availablePrintedVouchers

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice && <Alert tone="success">{notice}</Alert>}
      <h1 className="text-chapter">المدفوعات والتوصيل</h1>
      <form
        key={JSON.stringify(filters)}
        className="grid gap-3 text-base sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          const entries = Array.from(new FormData(event.currentTarget)).filter(
            ([, value]) => value !== '',
          )
          void navigate({ search: orderFilters.parse(Object.fromEntries(entries)) })
        }}
      >
        <input
          className={inputClass}
          type="search"
          name="query"
          aria-label="مرجع الطلب"
          placeholder="مرجع الطلب"
          maxLength={120}
          defaultValue={filters.query}
        />
        <select
          className={inputClass}
          name="method"
          defaultValue={filters.method}
          aria-label="طريقة الدفع"
        >
          <option value="">كل الطرق</option>
          <option value="baridimob">بريدي موب</option>
          <option value="ccp">مكتب البريد</option>
          <option value="cod">الدفع عند الاستلام</option>
        </select>
        <select
          className={inputClass}
          name="status"
          defaultValue={filters.status}
          aria-label="حالة الطلب"
        >
          <option value="">كل الحالات</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={busy !== null}>
          تصفية
        </Button>
      </form>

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
        <ul className="divide-y divide-border-soft">
          {result.data.orders.map((order) => (
            <OrderRow
              key={`${order.id}:${order.receipt?.submitted_at}`}
              order={order}
              availableVouchers={availableVouchers}
              busy={busy}
              run={run}
            />
          ))}
          {result.data.orders.length === 0 ? (
            <li className="py-4 text-base text-muted">لا توجد طلبات بعد.</li>
          ) : null}
        </ul>
        <Pagination
          total={result.data.total}
          page={filters.page}
          disabled={!!busy}
          onChange={(page) => void navigate({ search: { ...filters, page } })}
        />
      </Card>
    </div>
  )
}

function OrderRow({
  order,
  availableVouchers,
  busy,
  run,
}: {
  order: Orders['orders'][number]
  availableVouchers: Orders['availablePrintedVouchers']
  busy: string | null
  run: (id: string, action: () => Promise<{ ok: boolean; message?: string }>) => Promise<void>
}) {
  const [chosenVoucherId, choose] = useState('')
  const [reconciled, setReconciled] = useState(false)
  const [dialog, setDialog] = useState<'reject' | 'return' | 'deliver' | null>(null)
  function confirm(reason: string) {
    const orderId = order.id
    const action = dialog
    setDialog(null)
    void run(orderId, () =>
      action === 'reject'
        ? rejectPaymentOrderFn({ data: { orderId, reason } })
        : action === 'return'
          ? confirmCodReturnFn({ data: { orderId, reason } })
          : confirmCodDeliveryFn({ data: { orderId } }),
    )
  }
  const shipment = order.shipment
  const isCodActive =
    order.payment_method === 'cod' &&
    order.status !== 'rejected' &&
    order.status !== 'cancelled' &&
    shipment?.status !== 'delivered' &&
    shipment?.status !== 'returned'

  return (
    <li key={order.id} className="space-y-2 py-3">
      <details>
        <summary className="cursor-pointer py-2 text-base">
          <span className="inline-flex max-w-full flex-wrap items-center gap-2 align-middle">
            <bdi dir="ltr" className="font-mono text-[16px] font-bold">
              {order.reference}
            </bdi>
            <Badge
              tone={
                order.status === 'approved'
                  ? 'success'
                  : order.status === 'pending_review' || order.status === 'awaiting_payment'
                    ? 'warning'
                    : order.status === 'rejected'
                      ? 'danger'
                      : 'neutral'
              }
            >
              {ORDER_STATUS_LABELS[order.status] ?? order.status}
            </Badge>
            <bdi>
              {order.payment_method === 'cod'
                ? 'عند الاستلام'
                : order.payment_method === 'ccp'
                  ? 'CCP'
                  : 'BaridiMob'}
            </bdi>
            <span className="text-base text-muted">
              {order.amount_dzd + order.delivery_fee_dzd} دج
            </span>
            <span className="text-[15px] text-muted">{formatArabicDate(order.created_at)}</span>
          </span>
        </summary>
        <div className="space-y-3 py-3">
          <p className="break-all text-base">
            <bdi>{order.email ?? '—'}</bdi> · {order.season}
          </p>
          {order.voucherStatus && (
            <Badge tone="info">
              الكود:{' '}
              {
                {
                  available: 'متاح',
                  reserved: 'محجوز',
                  active: 'نشط',
                  redeemed: 'مستعمل',
                  revoked: 'مبطل',
                }[order.voucherStatus]
              }
            </Badge>
          )}
          {order.payment_method === 'ccp' || order.payment_method === 'baridimob' ? (
            <AdminOrderReceiptPanel
              method={order.payment_method}
              status={order.status}
              amountDzd={order.amount_dzd}
              receipt={order.receipt}
              userRejectedCount={order.userRejectedCount}
              reconciled={reconciled}
              onToggleReconciled={setReconciled}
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

          {dialog ? (
            <OrderDialog
              kind={dialog}
              reference={order.reference}
              onCancel={() => setDialog(null)}
              onConfirm={confirm}
            />
          ) : null}
          <fieldset disabled={busy !== null} className="flex min-w-0 flex-wrap gap-2">
            {order.payment_method !== 'cod' && order.status === 'pending_review' ? (
              <>
                <Button
                  size="sm"
                  disabled={!reconciled}
                  onClick={() =>
                    void run(order.id, async () => {
                      const response = await approvePaymentOrderFn({
                        data: { orderId: order.id, confirmedReconciled: true },
                      })
                      return response
                    })
                  }
                >
                  موافقة وتوليد كود
                </Button>
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={busy === order.id}
                  onClick={() => setDialog('reject')}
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
                      onChange={(event) => choose(event.target.value)}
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
                    onClick={() => setDialog('deliver')}
                  >
                    تأكيد التسليم وتفعيل الكود
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  tone="danger"
                  disabled={busy === order.id}
                  onClick={() => setDialog('return')}
                >
                  تأكيد الإرجاع وإبطال الكود
                </Button>
              </>
            ) : null}
          </fieldset>
        </div>
      </details>
    </li>
  )
}
