import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import {
  ALGERIAN_WILAYAS,
  getCommunesForWilaya,
} from '#/features/billing/data/algerian-administrative-divisions'
import { CONTRACT_SUMMARY_AR, deliverySchema, orderTotal } from '#/features/billing/logic/order'
import type { PaymentInfo } from '#/features/billing/logic/receipt'
import { createOrderFn } from '#/features/billing/server/billing.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { OrderListCard, type StudentOrderView } from './OrderListCard'
import { PaymentInstructionsCard } from './PaymentInstructionsCard'
import { ReceiptUploadForm } from './ReceiptUploadForm'

type Plan = { id: string; name: string; priceDzd: number; deliveryFeeDzd: number }

export function SubscriptionPanel({
  userId,
  plan,
  payment,
  hasActiveSubscription,
  orders,
}: {
  userId: string
  plan: Plan | null
  payment: PaymentInfo
  hasActiveSubscription: boolean
  orders: StudentOrderView[]
}) {
  const router = useRouter()
  const [method, setMethod] = useState<'ccp' | 'baridimob' | 'cod'>('baridimob')
  const [accepted, setAccepted] = useState(false)
  const [delivery, setDelivery] = useState({
    fullName: '',
    phone: '',
    wilaya: '',
    commune: '',
    deliveryType: 'office' as 'office' | 'home',
    address: '',
  })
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

  const openOrder = orders.find(
    (order) => order.status === 'awaiting_payment' || order.status === 'pending_review',
  )
  const openDigitalOrder =
    openOrder && openOrder.payment_method !== 'cod' && openOrder.status === 'awaiting_payment'
      ? openOrder
      : null

  async function submitOrder(event: React.FormEvent) {
    event.preventDefault()
    if (!accepted || busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const parsedDelivery = method === 'cod' ? deliverySchema.safeParse(delivery) : null
      if (parsedDelivery && !parsedDelivery.success) {
        setError(parsedDelivery.error.issues[0]?.message ?? 'بيانات التوصيل غير مكتملة')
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
      setNotice(
        method === 'cod'
          ? 'سُجّل طلب الدفع عند الاستلام. سيُؤكَّد هاتفياً، ويبقى كود البطاقة غير قابل للتفعيل قبل التسليم.'
          : 'سُجّل الطلب. حوّل المبلغ ثم أرفق صورة الوصل أو ملف PDF أسفله.',
      )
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
        <SectionTitle title="الاشتراك والدفع وتفعيل الموسم" hint={plan.name} />
        <div className="rounded-[12px] border-2 border-primary/20 bg-surface-soft p-4">
          <p className="text-[16px] font-semibold text-muted">قيمة الاشتراك لهذا الموسم</p>
          <div className="mt-1 flex flex-wrap items-end gap-2">
            <span className="font-heading text-[38px] font-extrabold text-primary tabular">
              {plan.priceDzd.toLocaleString('en-US')}
            </span>
            <span className="pb-1 text-[18px] font-bold text-text">دج فقط</span>
          </div>
          <p className="mt-1 text-[16px] text-muted">تفعيل الموسم حتى 30 جوان</p>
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

      {!hasActiveSubscription && !openOrder ? (
        <Card className="space-y-4">
          <SectionTitle
            title="طلب الاشتراك"
            hint="اختر الطريقة الأنسب لك ثم أنشئ الطلب لإرفاق الوصل."
          />
          <form onSubmit={(event) => void submitOrder(event)} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-[16px] font-semibold">طريقة الدفع</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { value: 'baridimob', label: 'بريدي موب (BaridiMob)' },
                  { value: 'ccp', label: 'مكتب البريد (CCP)' },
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
                    name="fullName"
                    autoComplete="name"
                    className={inputClass}
                    value={delivery.fullName}
                    onChange={(event) => setDelivery({ ...delivery, fullName: event.target.value })}
                  />
                </Field>
                <Field label="رقم الهاتف" hint="مثال: 0551234567">
                  <input
                    name="phone"
                    autoComplete="tel"
                    className={inputClass}
                    inputMode="tel"
                    dir="ltr"
                    value={delivery.phone}
                    onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })}
                  />
                </Field>
                <Field label="الولاية">
                  <select
                    name="wilaya"
                    className={inputClass}
                    value={delivery.wilaya}
                    required
                    onChange={(event) =>
                      setDelivery({ ...delivery, wilaya: event.target.value, commune: '' })
                    }
                  >
                    <option value="">اختر الولاية</option>
                    {ALGERIAN_WILAYAS.map((wilaya) => (
                      <option key={wilaya.id} value={wilaya.name}>
                        {wilaya.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="البلدية">
                  <select
                    name="commune"
                    className={inputClass}
                    value={delivery.commune}
                    required
                    disabled={!delivery.wilaya}
                    onChange={(event) => setDelivery({ ...delivery, commune: event.target.value })}
                  >
                    <option value="">اختر البلدية</option>
                    {getCommunesForWilaya(delivery.wilaya).map((commune) => (
                      <option key={commune} value={commune}>
                        {commune}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="نوع التوصيل">
                  <select
                    name="deliveryType"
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
                    name="address"
                    autoComplete="street-address"
                    className={inputClass}
                    value={delivery.address}
                    onChange={(event) => setDelivery({ ...delivery, address: event.target.value })}
                  />
                </Field>
              </div>
            ) : (
              <PaymentInstructionsCard
                method={method}
                payment={payment}
                amountDzd={plan.priceDzd}
              />
            )}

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

            <Button type="submit" size="lg" disabled={!accepted || busy}>
              {busy ? 'جارٍ إنشاء الطلب…' : 'إنشاء طلب الاشتراك'}
            </Button>
          </form>
        </Card>
      ) : null}

      {openDigitalOrder && openDigitalOrder.payment_method !== 'cod' ? (
        <ReceiptUploadForm
          userId={userId}
          orderId={openDigitalOrder.id}
          reference={openDigitalOrder.reference}
          method={openDigitalOrder.payment_method}
          payment={payment}
          amountDzd={openDigitalOrder.amount_dzd}
          onUploaded={() => router.invalidate()}
        />
      ) : null}

      <OrderListCard
        userId={userId}
        orders={orders}
        payment={payment}
        hasActiveSubscription={hasActiveSubscription}
      />
    </div>
  )
}
