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
  approvePaymentOrderFn,
  confirmCodDeliveryFn,
  confirmCodReturnFn,
  listOrdersFn,
  rejectPaymentOrderFn,
  reserveCodVoucherFn,
} from '#/features/admin/server/orders.fns'
import { ORDER_STATUS_LABELS } from '#/features/billing/logic/order'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/admin/orders')({
  loader: () => listOrdersFn(),
  component: AdminOrdersPage,
})

function AdminOrdersPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [issuecode, setIssuedCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [voucherId, setVoucherId] = useState('')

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

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {issuecode ? (
        <Alert tone="success" title="تم توليد كود الاشتراك">
          <p className="text-[16px]">
            سلّم هذا الكود للطالب مرة واحدة فقط:{' '}
            <bdi dir="ltr" className="font-mono text-[18px] font-bold">
              {issuecode}
            </bdi>
          </p>
          <p className="mt-1 text-[15px] text-muted">
            الكود مخزّن مشفّراً؛ لن يُعرض مجدداً في هذه اللوحة.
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
          hint="الموافقة على CCP/BaridiMob تولّد كوداً فريداً وتفعّل الاشتراك."
        />
        <ul className="divide-y divide-border">
          {result.data.orders.map((order) => {
            const shipment = order.shipment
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
                    {ORDER_STATUS_LABELS[order.status as keyof typeof ORDER_STATUS_LABELS] ??
                      order.status}
                  </Badge>
                  <span className="text-[15px] text-muted">
                    {order.email ?? '—'} · {order.amount_dzd + order.delivery_fee_dzd} دج
                  </span>
                  <span className="text-[15px] text-muted">
                    {formatArabicDate(order.created_at)}
                  </span>
                </div>

                {order.receipt ? (
                  <p className="text-[15px] text-muted">
                    وصل CCP:{' '}
                    {order.receipt.transaction_ref ? (
                      <bdi dir="ltr">{order.receipt.transaction_ref}</bdi>
                    ) : (
                      'بدون مرجع'
                    )}{' '}
                    ·{' '}
                    {order.receiptUrl ? (
                      <a
                        href={order.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-link underline"
                      >
                        عرض الوصل (رابط مؤقت)
                      </a>
                    ) : (
                      'تعذّر إنشاء رابط الوصل'
                    )}
                  </p>
                ) : null}

                {shipment ? (
                  <p className="text-[15px] text-muted">
                    توصيل: {shipment.full_name} · <bdi dir="ltr">{shipment.phone}</bdi> ·{' '}
                    {shipment.wilaya} / {shipment.commune} ·{' '}
                    {shipment.delivery_type === 'home' ? 'للمنزل' : 'مكتب البريد'} · الحالة:{' '}
                    {shipment.status}
                  </p>
                ) : null}

                {order.rejection_reason ? (
                  <p className="text-[15px] text-danger">سبب الرفض: {order.rejection_reason}</p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {order.status === 'pending_review' ? (
                    <>
                      <Button
                        size="sm"
                        disabled={busy === order.id}
                        onClick={() =>
                          void (async () => {
                            setBusy(order.id)
                            setError(null)
                            const response = await approvePaymentOrderFn({
                              data: { orderId: order.id },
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

                  {order.payment_method === 'cod' &&
                  order.status === 'approved' &&
                  shipment?.status !== 'delivered' ? (
                    <>
                      <input
                        className={`${inputClass} min-h-12 max-w-[240px] text-[15px]`}
                        placeholder="معرّف كود مطبوع لحجزه"
                        value={voucherId}
                        onChange={(event) => setVoucherId(event.target.value)}
                      />
                      <Button
                        size="sm"
                        tone="secondary"
                        disabled={!voucherId || busy === order.id}
                        onClick={() =>
                          void run(order.id, () =>
                            reserveCodVoucherFn({ data: { orderId: order.id, voucherId } }),
                          )
                        }
                      >
                        حجز كود للشحنة
                      </Button>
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
                      <Button
                        size="sm"
                        tone="secondary"
                        onClick={() => {
                          const reason = window.prompt('سبب الإرجاع:')
                          if (!reason) return
                          void run(order.id, () =>
                            confirmCodReturnFn({ data: { orderId: order.id, reason } }),
                          )
                        }}
                      >
                        إرجاع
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

      <Card>
        <SectionTitle
          title="أكواد مطبوعة متاحة"
          hint="اختر الكود المرفق بالبطاقة قبل تأكيد التسليم."
        />
        <Field label="معرّفات الأكواد المتاحة">
          <p className="text-[15px] leading-7 text-muted">
            {result.data.availablePrintedVouchers.length
              ? result.data.availablePrintedVouchers.map((voucher) => voucher.id).join('، ')
              : 'لا توجد أكواد مطبوعة متاحة.'}
          </p>
        </Field>
      </Card>
    </div>
  )
}
