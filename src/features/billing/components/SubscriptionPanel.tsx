import { useRouter } from '@tanstack/react-router'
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
  CONTRACT_SUMMARY_AR,
  deliverySchema,
  ORDER_STATUS_LABELS,
  orderTotal,
} from '#/features/billing/logic/order'
import {
  activateOrderFn,
  createOrderFn,
  submitReceiptFn,
} from '#/features/billing/server/billing.fns'
import { formatArabicDate } from '#/lib/dates'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'

type Plan = { id: string; name: string; priceDzd: number; deliveryFeeDzd: number }
type Payment = {
  ccpAccount: string
  ccpKey: string
  baridimobPhone: string
  instructionsAr: string
}
type Order = {
  id: string
  reference: string
  payment_method: 'ccp' | 'baridimob' | 'cod'
  status: string
  amount_dzd: number
  delivery_fee_dzd: number
  created_at: string
  rejection_reason: string | null
}

export function SubscriptionPanel({
  userId,
  plan,
  payment,
  hasActiveSubscription,
  orders,
}: {
  userId: string
  plan: Plan | null
  payment: Payment
  hasActiveSubscription: boolean
  orders: Order[]
}) {
  const router = useRouter()
  const [method, setMethod] = useState<'ccp' | 'baridimob' | 'cod'>('ccp')
  const [accepted, setAccepted] = useState(false)
  const [delivery, setDelivery] = useState({
    fullName: '',
    phone: '',
    wilaya: '',
    commune: '',
    deliveryType: 'office' as 'office' | 'home',
    address: '',
  })
  const [created, setCreated] = useState<{ orderId: string; reference: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (!plan) {
    return (
      <Alert tone="warning" title="لا توجد خطة اشتراك نشطة">
        لم يضبط المالك بعد سعر الاشتراك لهذا الموسم. تواصل مع الدعم.
      </Alert>
    )
  }

  async function submitOrder() {
    setBusy(true)
    setError(null)
    try {
      const parsedDelivery = method === 'cod' ? deliverySchema.safeParse(delivery) : null
      if (parsedDelivery && !parsedDelivery.success) {
        setError(parsedDelivery.error.issues[0]?.message ?? 'بيانات التوصيل غير مكتملة')
        setBusy(false)
        return
      }
      const response = await createOrderFn({
        data: {
          method,
          acceptContract: true,
          ...(parsedDelivery?.success ? { delivery: parsedDelivery.data } : {}),
        },
      })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }
      setCreated({ orderId: response.data.orderId, reference: response.data.reference })
      setNotice(
        method === 'cod'
          ? 'سُجّل طلب الدفع عند الاستلام. سيُؤكَّد هاتفياً، ويبقى كود البطاقة غير قابل للتفعيل قبل التسليم.'
          : 'سُجّل الطلب. حوّل المبلغ ثم ارفع صورة الوصل أسفله.',
      )
      await router.invalidate()
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  async function uploadReceipt(file: File) {
    if (!created) return
    setBusy(true)
    setError(null)
    try {
      const supabase = createSupabaseBrowserClient()
      const path = `${userId}/${created.orderId}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
      const { error: uploadError } = await supabase.storage
        .from('payment-receipts')
        .upload(path, file, { upsert: true, contentType: file.type })

      if (uploadError) {
        setError('تعذّر رفع الوصل. تحقق من حجم الملف ونوعه.')
        return
      }

      const response = await submitReceiptFn({
        data: { orderId: created.orderId, receiptPath: path, receiptMime: file.type },
      })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }
      setNotice('وصل الاستلام في المراجعة. ستُصدر لك إشعار عند الموافقة مع زر تفعيل مباشر.')
      await router.invalidate()
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <SectionTitle title="اشتراك موسم البكالوريا" hint={plan.name} />
        <div className="flex flex-wrap items-end gap-2">
          <span className="font-heading text-[34px] font-extrabold text-primary tabular">
            {plan.priceDzd.toLocaleString('en-US')}
          </span>
          <span className="pb-1 text-[16px] text-muted">دج — حتى 30 جوان</span>
        </div>
        {plan.deliveryFeeDzd > 0 ? (
          <p className="text-[15px] text-muted">
            الدفع عند الاستلام: تُضاف رسوم توصيل {plan.deliveryFeeDzd} دج. المجموع{' '}
            {orderTotal(plan.priceDzd, plan.deliveryFeeDzd)} دج.
          </p>
        ) : null}
        {hasActiveSubscription ? (
          <Alert tone="success">لديك اشتراك نشط لهذا الموسم — لا حاجة لطلب جديد.</Alert>
        ) : null}
      </Card>

      {!hasActiveSubscription ? (
        <Card className="space-y-4">
          <SectionTitle title="طلب الاشتراك" hint="اختر طريقة الدفع ثم وافق على شروط الاشتراك." />
          <fieldset>
            <legend className="mb-2 text-[16px] font-semibold">طريقة الدفع</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { value: 'ccp', label: 'CCP' },
                { value: 'baridimob', label: 'BaridiMob' },
                { value: 'cod', label: 'الدفع عند الاستلام' },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMethod(option.value as 'ccp' | 'baridimob' | 'cod')}
                  aria-pressed={method === option.value}
                  className={`min-h-[52px] rounded-[8px] border-2 px-3 text-[16px] font-semibold ${
                    method === option.value
                      ? 'border-primary bg-surface-soft text-primary'
                      : 'border-border'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          {method === 'cod' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="الاسم الكامل">
                <input
                  className={inputClass}
                  value={delivery.fullName}
                  onChange={(event) => setDelivery({ ...delivery, fullName: event.target.value })}
                />
              </Field>
              <Field label="رقم الهاتف" hint="مثال: 0551234567">
                <input
                  className={inputClass}
                  inputMode="tel"
                  dir="ltr"
                  value={delivery.phone}
                  onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })}
                />
              </Field>
              <Field label="الولاية">
                <input
                  className={inputClass}
                  value={delivery.wilaya}
                  onChange={(event) => setDelivery({ ...delivery, wilaya: event.target.value })}
                />
              </Field>
              <Field label="البلدية">
                <input
                  className={inputClass}
                  value={delivery.commune}
                  onChange={(event) => setDelivery({ ...delivery, commune: event.target.value })}
                />
              </Field>
              <Field label="نوع التوصيل">
                <select
                  className={inputClass}
                  value={delivery.deliveryType}
                  onChange={(event) =>
                    setDelivery({
                      ...delivery,
                      deliveryType: event.target.value as 'office' | 'home',
                    })
                  }
                >
                  <option value="office">مكتب التوصيل</option>
                  <option value="home">إلى المنزل</option>
                </select>
              </Field>
              <Field label="العنوان" hint="مطلوب عند التوصيل إلى المنزل">
                <input
                  className={inputClass}
                  value={delivery.address}
                  onChange={(event) => setDelivery({ ...delivery, address: event.target.value })}
                />
              </Field>
            </div>
          ) : null}

          <label className="flex items-start gap-2 text-[15px] leading-7">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-1 h-5 w-5 accent-[#315787]"
            />
            <span>{CONTRACT_SUMMARY_AR}</span>
          </label>

          {error ? <Alert tone="danger">{error}</Alert> : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}

          {!created ? (
            <Button size="lg" disabled={!accepted || busy} onClick={() => void submitOrder()}>
              {busy ? 'جارٍ إنشاء الطلب…' : 'إنشاء طلب الاشتراك'}
            </Button>
          ) : null}
        </Card>
      ) : null}

      {created && method !== 'cod' ? (
        <Card className="space-y-3">
          <SectionTitle
            title="بيانات التحويل"
            hint={`مرجع الطلب ${created.reference} — اكتبه على الوصل.`}
          />
          <ul className="space-y-1 text-[16px] leading-8">
            <li>
              CCP: <bdi dir="ltr">{payment.ccpAccount || 'لم تُضبط بعد — تواصل مع الدعم'}</bdi>
            </li>
            <li>
              المفتاح: <bdi dir="ltr">{payment.ccpKey || '—'}</bdi>
            </li>
            <li>
              BaridiMob: <bdi dir="ltr">{payment.baridimobPhone || '—'}</bdi>
            </li>
          </ul>
          {payment.instructionsAr ? (
            <p className="rounded-[8px] bg-surface-soft p-3 text-[15px] leading-7">
              {payment.instructionsAr}
            </p>
          ) : null}
          <label className="block">
            <span className="mb-1 block text-[16px] font-semibold">رفع صورة الوصل</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void uploadReceipt(file)
              }}
              className="block min-h-12 w-full rounded-[8px] border-2 border-control-border p-2 text-[16px]"
            />
          </label>
          <p className="text-[15px] text-muted">
            الملف يُحفظ في مساحة خاصة، ولا يُرى إلا لك وللإدارة عبر رابط موقّع قصير الأجل.
          </p>
        </Card>
      ) : null}

      {orders.length > 0 ? (
        <Card>
          <SectionTitle title="طلباتك" />
          <ul className="divide-y divide-border">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-[16px] font-semibold" dir="ltr">
                    <bdi>{order.reference}</bdi>
                  </p>
                  <p className="text-[15px] text-muted">
                    {formatArabicDate(order.created_at)} —{' '}
                    {order.amount_dzd + order.delivery_fee_dzd} دج
                  </p>
                  {order.rejection_reason ? (
                    <p className="mt-1 text-[15px] text-danger">
                      سبب الرفض: {order.rejection_reason}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      order.status === 'approved'
                        ? 'success'
                        : order.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </Badge>
                  {order.status === 'approved' && !hasActiveSubscription ? (
                    <ActivateButton orderId={order.id} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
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
