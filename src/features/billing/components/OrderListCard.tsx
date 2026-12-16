import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, SectionTitle } from '#/components/ui/primitives'
import {
  canCancelUnpaidOrder,
  ORDER_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
} from '#/features/billing/logic/order'
import type { PaymentInfo } from '#/features/billing/logic/receipt'
import { activateOrderFn, getOrderVoucherCodeFn } from '#/features/billing/server/billing.fns'
import { formatArabicDate } from '#/lib/dates'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { nextAction, orderStep } from '../logic/checkout'
import { CancelOrderButton } from './CancelOrderButton'
import { ReceiptUploadForm } from './ReceiptUploadForm'

export type StudentOrderView = {
  id: string
  reference: string
  payment_method: 'ccp' | 'baridimob' | 'cod'
  status: string
  amount_dzd: number
  delivery_fee_dzd: number
  created_at: string
  rejection_reason: string | null
  voucherStatus: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked' | null
  voucherRedeemedAt: string | null
  voucherRedeemedBySelf: boolean
  hasReceipt: boolean
  shipmentStatus: string | null
}

const METHOD_LABELS: Record<StudentOrderView['payment_method'], string> = {
  ccp: 'CCP',
  baridimob: 'BaridiMob',
  cod: 'الدفع عند الاستلام',
}

export function OrderListCard({
  userId,
  orders,
  payment,
  hasActiveSubscription,
  expired,
}: {
  userId: string
  orders: StudentOrderView[]
  payment: PaymentInfo
  hasActiveSubscription: boolean
  expired: boolean
}) {
  const router = useRouter()
  const [uploadOrderId, setUploadOrderId] = useState<string | null>(
    () => orders.find((o) => orderStep(o) === 'upload')?.id ?? null,
  )
  const [cancelNotice, setCancelNotice] = useState<string | null>(null)

  if (orders.length === 0) return null

  return (
    <Card>
      <SectionTitle
        title="طلبات السنة الدراسية"
        action={
          <Button tone="ghost" onClick={() => void router.invalidate()}>
            تحديث الحالة
          </Button>
        }
      />
      {cancelNotice ? <Alert tone="success">{cancelNotice}</Alert> : null}
      <ul className="divide-y divide-border-soft">
        {orders.map((order) => {
          const step = orderStep(order)
          const canUpload =
            !expired && !hasActiveSubscription && (step === 'upload' || step === 'correct')
          const canActivateOrGift = !expired && step === 'activate'

          return (
            <li key={order.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[16px] font-semibold">
                    <bdi dir="ltr">{order.reference}</bdi> ·{' '}
                    <bdi>{METHOD_LABELS[order.payment_method]}</bdi>
                  </p>
                  <p className="text-[15px] text-muted">
                    {formatArabicDate(order.created_at)} —{' '}
                    {order.amount_dzd + order.delivery_fee_dzd} دج
                  </p>
                  {order.shipmentStatus && (
                    <p className="text-base">
                      التوصيل: {SHIPMENT_STATUS_LABELS[order.shipmentStatus]}
                    </p>
                  )}
                  {!expired &&
                    step !== 'redeemed' &&
                    !(hasActiveSubscription && step === 'card') && (
                      <p className="mt-2 text-base text-secondary">{nextAction[step]}</p>
                    )}
                  {order.rejection_reason ? (
                    <p className="mt-1 text-[15px] text-danger">
                      سبب الرفض: {order.rejection_reason}
                    </p>
                  ) : null}
                  {order.voucherStatus === 'redeemed' ? (
                    <p className="mt-1 text-[15px] text-success">
                      {order.voucherRedeemedBySelf
                        ? 'تم تفعيل اشتراكك بهذا الكود.'
                        : 'تم تفعيل الكود لحساب مستفيد.'}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      order.status === 'approved'
                        ? 'success'
                        : order.status === 'rejected'
                          ? 'danger'
                          : order.status === 'cancelled'
                            ? 'neutral'
                            : 'warning'
                    }
                  >
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </Badge>

                  {canUpload ? (
                    <Button
                      size="sm"
                      tone="secondary"
                      onClick={() =>
                        setUploadOrderId((current) => (current === order.id ? null : order.id))
                      }
                    >
                      {uploadOrderId === order.id
                        ? 'طيّ تعليمات الدفع'
                        : order.status === 'rejected'
                          ? 'إعادة رفع الوصل'
                          : 'رفع الوصل'}
                    </Button>
                  ) : null}

                  {canActivateOrGift && !hasActiveSubscription ? (
                    <ActivateButton orderId={order.id} />
                  ) : null}
                  {!expired && canCancelUnpaidOrder(order.status, order.hasReceipt) ? (
                    <CancelOrderButton
                      orderId={order.id}
                      onCancelled={() =>
                        setCancelNotice('أُلغي الطلب. يمكنك الآن اختيار طريقة دفع أخرى.')
                      }
                    />
                  ) : null}
                </div>
              </div>

              {canActivateOrGift ? <GiftCodeBox orderId={order.id} /> : null}

              {canUpload && uploadOrderId === order.id && order.payment_method !== 'cod' ? (
                <ReceiptUploadForm
                  userId={userId}
                  orderId={order.id}
                  reference={order.reference}
                  method={order.payment_method}
                  payment={payment}
                  amountDzd={order.amount_dzd}
                  isReupload={order.status === 'rejected'}
                  onUploaded={async () => {
                    setUploadOrderId(null)
                    await router.invalidate()
                  }}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function ActivateButton({ orderId }: { orderId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        size="sm"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError(null)
          void activateOrderFn({ data: { orderId } })
            .then(async (response) => {
              if (!response.ok) setError(response.message)
              else await router.invalidate()
            })
            .catch(() => setError('تعذّر التفعيل. أعد المحاولة.'))
            .finally(() => setBusy(false))
        }}
      >
        {busy ? 'جارٍ التفعيل…' : 'تفعيل اشتراكي'}
      </Button>
      {error ? <span className="text-[15px] text-danger">{error}</span> : null}
    </span>
  )
}

function GiftCodeBox({ orderId }: { orderId: string }) {
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function revealCode() {
    setBusy(true)
    setError(null)
    try {
      const response = await getOrderVoucherCodeFn({ data: { orderId } })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }
      if (!response.data.code) {
        setError('الكود مستعمل بالفعل أو غير متاح للعرض.')
        return
      }
      setCode(response.data.code)
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-3">
      {!code ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[15px] text-muted">
            تريد إهداء هذا الاشتراك؟ اعرض الكود وانسخه قبل التفعيل.
          </p>
          <Button size="sm" tone="ghost" disabled={busy} onClick={() => void revealCode()}>
            {busy ? 'جارٍ التحضير…' : 'عرض الكود ونسخه'}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[15px] text-muted">كود الإهداء (لا تشاركه إلا مع المستفيد):</p>
            <p className="font-mono text-[17px] font-bold text-text" dir="ltr">
              <bdi>{code}</bdi>
            </p>
          </div>
          <Button
            size="sm"
            tone="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(code).then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              })
            }}
          >
            {copied ? 'تم النسخ' : 'نسخ الكود'}
          </Button>
        </div>
      )}
      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  )
}
