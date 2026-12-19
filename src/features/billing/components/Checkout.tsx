import { useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useState } from 'react'
import { Alert, Button, Card } from '#/components/ui/primitives'
import { type DeliveryInput, orderTotal } from '../logic/order'
import type { PaymentInfo } from '../logic/receipt'
import { createOrderFn } from '../server/billing.fns'
import { ContractConsent } from './ContractConsent'

const DeliveryFields = lazy(() => import('./DeliveryFields'))
type Plan = { id: string; name: string; priceDzd: number }
export function Checkout({
  plan,
  payment,
  renewing,
}: {
  plan: Plan
  payment: PaymentInfo
  renewing: boolean
}) {
  const router = useRouter()
  const options = [
    {
      id: 'baridimob',
      label: 'بريدي موب',
      hint: 'حوّل المبلغ ثم أرسل الوصل ورقم العملية.',
      available: !!payment.baridimobRip,
    },
    {
      id: 'ccp',
      label: 'مكتب البريد (CCP)',
      hint: 'اكتب مرجع الطلب والتاريخ على الوصل قبل تصويره.',
      available: !!payment.ccpAccount && !!payment.ccpKey,
    },
    {
      id: 'cod',
      label: 'الدفع عند الاستلام',
      hint: 'تستلم بطاقة تفعيل مطبوعة عبر ياليدين.',
      available: true,
    },
  ] as const
  const [method, setMethod] = useState<(typeof options)[number]['id'] | null>(null)
  const [delivery, setDelivery] = useState<DeliveryInput>({
    fullName: '',
    phone: '',
    wilayaId: '',
    communeId: '',
    deliveryType: 'office',
    address: '',
  })
  const [deliveryFeeDzd, setDeliveryFeeDzd] = useState<number | null>(null)
  const [accepted, accept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fee = method === 'cod' ? deliveryFeeDzd : 0
  const total = orderTotal(plan.priceDzd, fee ?? 0)

  function updateDelivery(next: DeliveryInput) {
    if (
      next.wilayaId !== delivery.wilayaId ||
      next.communeId !== delivery.communeId ||
      next.deliveryType !== delivery.deliveryType
    ) {
      accept(false)
    }
    setDelivery(next)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!method || busy || !accepted) return
    setBusy(true)
    setError('')
    try {
      const parsed =
        method === 'cod'
          ? (await import('../logic/delivery')).deliveryInputSchema.safeParse(delivery)
          : null
      if (parsed && !parsed.success) {
        setError(parsed.error.issues[0].message)
        return
      }
      const response = await createOrderFn({
        data: {
          method,
          planId: plan.id,
          priceDzd: plan.priceDzd,
          acceptContract: true,
          ...(parsed ? { delivery: parsed.data } : {}),
        },
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      await router.invalidate()
      window.scrollTo({ top: 0 })
    } catch {
      setError('تعذّر تأكيد إنشاء الطلب. حدّث الصفحة وتحقّق من طلباتك قبل تحويل أي مبلغ.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <legend className="mb-3 font-heading text-2xl font-bold">اختر طريقة الدفع</legend>
          {options.map((o) => (
            <label
              key={o.id}
              className="group flex min-h-14 cursor-pointer items-start gap-3 rounded-control border-2 border-text bg-surface p-3 transition has-checked:bg-accent-yellow has-checked:shadow-hard-sm has-disabled:cursor-not-allowed has-disabled:opacity-60"
            >
              <input
                type="radio"
                name="method"
                value={o.id}
                disabled={!o.available}
                checked={method === o.id}
                onChange={() => {
                  setMethod(o.id)
                  setDeliveryFeeDzd(o.id === 'cod' ? null : 0)
                  accept(false)
                  setError('')
                }}
                className="mt-1 size-5 shrink-0 accent-secondary"
              />
              <span>
                {o.label}
                <span className="block text-base text-muted group-has-checked:text-text">
                  {o.available ? o.hint : 'غير متاح حاليًا'}
                </span>
              </span>
            </label>
          ))}
          {method === 'cod' && (
            <Suspense fallback={<p role="status">تحميل بيانات التوصيل…</p>}>
              <DeliveryFields
                value={delivery}
                update={updateDelivery}
                onFeeChange={setDeliveryFeeDzd}
              />
            </Suspense>
          )}
          <dl className="space-y-2 border-y-2 border-border py-4 text-base" aria-live="polite">
            <div className="flex flex-wrap justify-between gap-2">
              <dt>{plan.name}</dt>
              <dd>{plan.priceDzd.toLocaleString('en-US')} دج</dd>
            </div>
            {method === 'cod' && (
              <div className="flex justify-between">
                <dt>رسوم التوصيل</dt>
                <dd>
                  {fee === null
                    ? 'اختر البلدية'
                    : fee === 0
                      ? 'مجاني'
                      : `${fee.toLocaleString('en-US')} دج`}
                </dd>
              </div>
            )}
            {method && (
              <div className="flex flex-wrap justify-between gap-2 font-semibold text-xl">
                <dt>المبلغ الإجمالي</dt>
                <dd>
                  {method === 'cod' && fee === null ? '—' : `${total.toLocaleString('en-US')} دج`}
                </dd>
              </div>
            )}
          </dl>
          {method && (
            <>
              {method === 'cod' && fee === null && (
                <p role="status" className="text-base text-muted">
                  اختر الولاية والبلدية ونوع التوصيل لاحتساب المبلغ بدقة.
                </p>
              )}
              <p className="text-base text-muted">
                {method === 'cod'
                  ? 'الدفع عند استلام البطاقة. لا يُتاح التفعيل قبل تأكيد التسليم.'
                  : 'أنشئ الطلب للحصول على المرجع وتعليمات التحويل. نراجع الوصل يدويًا قبل إصدار الكود.'}
              </p>
              <ContractConsent accepted={accepted} onChange={accept} />
              {error && <Alert tone="danger">{error}</Alert>}
              <Button
                type="submit"
                className="w-full"
                disabled={!accepted || busy || (method === 'cod' && fee === null)}
              >
                {busy
                  ? 'جارٍ إنشاء الطلب…'
                  : method === 'cod'
                    ? 'تأكيد طلب البطاقة'
                    : renewing
                      ? 'إنشاء طلب التجديد'
                      : 'إنشاء طلب الاشتراك'}
              </Button>
            </>
          )}
        </fieldset>
      </form>
    </Card>
  )
}
