import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import {
  BrandSettingsCard,
  MethodologyFrameworksCard,
} from '#/features/admin/components/AdminSettingsPanels'
import type { BrandSettings, MethodologyFramework } from '#/features/admin/logic/settings'
import {
  getAdminSettingsFn,
  updatePaymentSettingsFn,
  updatePlanPriceFn,
  updateSeasonSettingsFn,
} from '#/features/admin/server/settings.fns'

export const Route = createFileRoute('/admin/settings')({
  loader: () => getAdminSettingsFn(),
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  const season = result.data.seasons[0]
  const plan = result.data.plans[0]
  const payment = result.data.payment
  const brand = result.data.brand
  const methodologyFrameworks = result.data.methodologyFrameworks

  return (
    <SettingsForms
      key={`${season?.id}-${plan?.id}-${payment.ccpAccount ?? ''}-${payment.baridimobRip ?? ''}-${brand.subtitleAr}-${methodologyFrameworks.length}`}
      season={season}
      plan={plan}
      payment={payment}
      brand={brand}
      methodologyFrameworks={methodologyFrameworks}
      error={error}
      notice={notice}
      busy={busy}
      onSubmit={async (action) => {
        setBusy(true)
        setError(null)
        setNotice(null)
        const response = await action()
        setBusy(false)
        if (!response.ok) {
          setError(response.message ?? 'فشلت العملية')
          return
        }
        setNotice('تم الحفظ.')
        await router.invalidate()
      }}
    />
  )
}

type SeasonRow = {
  id: string
  name_ar: string
  slug: string
  ends_on: string
  enrollment_open: boolean
  message_ar: string | null
}
type PlanRow = {
  id: string
  name_ar: string
  price_dzd: number
  delivery_fee_dzd: number
  is_active: boolean
}

function SettingsForms({
  season,
  plan,
  payment,
  brand,
  methodologyFrameworks,
  error,
  notice,
  busy,
  onSubmit,
}: {
  season: SeasonRow | undefined
  plan: PlanRow | undefined
  payment: Record<string, string>
  brand: BrandSettings
  methodologyFrameworks: MethodologyFramework[]
  error: string | null
  notice: string | null
  busy: boolean
  onSubmit: (action: () => Promise<{ ok: boolean; message?: string }>) => Promise<void>
}) {
  const [seasonForm, setSeasonForm] = useState({
    endsOn: season?.ends_on ?? '2027-06-30',
    enrollmentOpen: season?.enrollment_open ?? true,
    message: season?.message_ar ?? '',
  })
  const [planForm, setPlanForm] = useState({
    price: plan?.price_dzd ?? 2000,
    deliveryFee: plan?.delivery_fee_dzd ?? 0,
    isActive: plan?.is_active ?? true,
  })
  const [paymentForm, setPaymentForm] = useState({
    baridimobRip: payment.baridimobRip ?? '',
    ccpAccount: payment.ccpAccount ?? '',
    ccpKey: payment.ccpKey ?? '',
    ccpHolderName: payment.ccpHolderName ?? '',
    ccpWilaya: payment.ccpWilaya ?? '',
    baridimobPhone: payment.baridimobPhone ?? '',
    instructionsAr: payment.instructionsAr ?? '',
  })

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Card className="space-y-3">
        <SectionTitle title="الموسم" hint="نهاية الموسم ثابتة في 30 جوان؛ لا تحويل تلقائي بعدها." />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="تاريخ النهاية">
            <input
              type="date"
              dir="ltr"
              className={inputClass}
              value={seasonForm.endsOn}
              onChange={(event) => setSeasonForm({ ...seasonForm, endsOn: event.target.value })}
            />
          </Field>
          <Field label="رسالة للطلاب">
            <input
              className={inputClass}
              value={seasonForm.message}
              onChange={(event) => setSeasonForm({ ...seasonForm, message: event.target.value })}
            />
          </Field>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            checked={seasonForm.enrollmentOpen}
            onChange={(event) =>
              setSeasonForm({ ...seasonForm, enrollmentOpen: event.target.checked })
            }
            className="h-5 w-5"
          />
          فتح الاشتراك لهذا الموسم
        </label>
        <Button
          disabled={busy || !season}
          onClick={() =>
            season
              ? void onSubmit(() =>
                  updateSeasonSettingsFn({
                    data: {
                      seasonId: season.id,
                      endsOn: seasonForm.endsOn,
                      enrollmentOpen: seasonForm.enrollmentOpen,
                      messageAr: seasonForm.message.trim() || null,
                    },
                  }),
                )
              : undefined
          }
        >
          حفظ الموسم
        </Button>
        {!season ? (
          <p className="text-[15px] text-danger">لا يوجد موسم في قاعدة البيانات.</p>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <SectionTitle
          title="السعر"
          hint="السعر الافتراضي 2,000 دج؛ التغيير فوري على الطلبات الجديدة."
        />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="سعر الموسم (دج)">
            <input
              type="number"
              className={inputClass}
              value={planForm.price}
              onChange={(event) => setPlanForm({ ...planForm, price: Number(event.target.value) })}
            />
          </Field>
          <Field label="رسوم التوصيل (دج)">
            <input
              type="number"
              className={inputClass}
              value={planForm.deliveryFee}
              onChange={(event) =>
                setPlanForm({ ...planForm, deliveryFee: Number(event.target.value) })
              }
            />
          </Field>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            checked={planForm.isActive}
            onChange={(event) => setPlanForm({ ...planForm, isActive: event.target.checked })}
            className="h-5 w-5"
          />
          الخطة متاحة للبيع
        </label>
        <Button
          disabled={busy || !plan}
          onClick={() =>
            plan
              ? void onSubmit(() =>
                  updatePlanPriceFn({
                    data: {
                      planId: plan.id,
                      priceDzd: planForm.price,
                      deliveryFeeDzd: planForm.deliveryFee,
                      isActive: planForm.isActive,
                    },
                  }),
                )
              : undefined
          }
        >
          حفظ الخطة
        </Button>
      </Card>

      <Card className="space-y-4">
        <SectionTitle
          title="بيانات الدفع (BaridiMob و CCP)"
          hint="تظهر هذه البيانات مباشرة للطالب مع أزرار النسخ وخطوات التحويل."
        />
        {!paymentForm.ccpHolderName.trim() || !paymentForm.ccpWilaya.trim() ? (
          <Alert tone="warning" title="بيانات الصك البريدي غير مكتملة">
            أدخل «الاسم واللقب كما يظهر في الصك البريدي» و«الولاية» لأن موظف البريد يشترطهما على
            الاستمارة الورقية للدفع عبر <bdi dir="ltr">CCP</bdi>.
          </Alert>
        ) : null}
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="رقم الـ RIP / RIB (بريدي موب)">
            <input
              className={inputClass}
              dir="ltr"
              value={paymentForm.baridimobRip}
              onChange={(event) =>
                setPaymentForm({ ...paymentForm, baridimobRip: event.target.value })
              }
              placeholder="رقم الحساب البريدي الكامل"
            />
          </Field>
          <Field label="رقم حساب CCP">
            <input
              className={inputClass}
              dir="ltr"
              value={paymentForm.ccpAccount}
              onChange={(event) =>
                setPaymentForm({ ...paymentForm, ccpAccount: event.target.value })
              }
              placeholder="رقم الحساب"
            />
          </Field>
          <Field label="المفتاح (Clé)">
            <input
              className={inputClass}
              dir="ltr"
              value={paymentForm.ccpKey}
              onChange={(event) => setPaymentForm({ ...paymentForm, ccpKey: event.target.value })}
              placeholder="المفتاح"
            />
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="الاسم واللقب (كما في الصك البريدي)">
            <input
              className={inputClass}
              value={paymentForm.ccpHolderName}
              onChange={(event) =>
                setPaymentForm({ ...paymentForm, ccpHolderName: event.target.value })
              }
              placeholder="الاسم واللقب الكامل"
            />
          </Field>
          <Field label="الولاية">
            <input
              className={inputClass}
              value={paymentForm.ccpWilaya}
              onChange={(event) =>
                setPaymentForm({ ...paymentForm, ccpWilaya: event.target.value })
              }
              placeholder="مثال: الجزائر / البليدة..."
            />
          </Field>
          <Field label="هاتف BaridiMob (اختياري)">
            <input
              className={inputClass}
              dir="ltr"
              value={paymentForm.baridimobPhone}
              onChange={(event) =>
                setPaymentForm({ ...paymentForm, baridimobPhone: event.target.value })
              }
            />
          </Field>
        </div>
        <Field label="ملاحظات إضافية للدفع">
          <textarea
            className={`${inputClass} min-h-20`}
            value={paymentForm.instructionsAr}
            onChange={(event) =>
              setPaymentForm({ ...paymentForm, instructionsAr: event.target.value })
            }
          />
        </Field>
        <Button
          disabled={busy}
          onClick={() => void onSubmit(() => updatePaymentSettingsFn({ data: paymentForm }))}
        >
          حفظ بيانات الدفع
        </Button>
      </Card>

      <BrandSettingsCard brand={brand} busy={busy} onSubmit={onSubmit} />

      <MethodologyFrameworksCard
        frameworks={methodologyFrameworks}
        busy={busy}
        onSubmit={onSubmit}
      />

      <Alert tone="warning" title="عمليات حساسة">
        كل عمليات الحفظ هنا تتطلب جلسة <bdi dir="ltr">aal2</bdi> ودور المالك، وتُسجَّل في سجل التدقيق
        على مستوى قاعدة البيانات.
      </Alert>
    </div>
  )
}
