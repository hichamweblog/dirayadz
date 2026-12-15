import { useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import type { PaymentInfo } from '#/features/billing/logic/receipt'

type PaymentInstructionsCardProps = {
  method: 'baridimob' | 'ccp'
  payment: PaymentInfo
  amountDzd?: number
  orderReference?: string
}

function CopyableFieldRow({
  label,
  value,
  copyLabel,
}: {
  label: string
  value: string
  copyLabel: string
}) {
  const [copied, setCopied] = useState(false)

  function handleCopy() {
    if (!value) return
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border-2 border-border bg-surface px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[15px] text-muted">{label}</p>
        <p className="mt-0.5 break-all font-mono text-[18px] font-bold text-text" dir="ltr">
          <bdi>{value}</bdi>
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        tone="secondary"
        className="min-h-12 shrink-0 px-4"
        onClick={handleCopy}
        aria-label={copyLabel}
      >
        <span aria-live="polite">{copied ? 'تم النسخ ✓' : 'نسخ'}</span>
      </Button>
    </div>
  )
}

function StaticInfoRow({
  label,
  value,
  ltr = false,
}: {
  label: string
  value: string
  ltr?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border-2 border-border bg-surface px-3 py-2.5">
      <span className="text-[15px] text-muted">{label}</span>
      <span className="text-[17px] font-bold text-text" dir={ltr ? 'ltr' : 'rtl'}>
        {ltr ? <bdi>{value}</bdi> : value}
      </span>
    </div>
  )
}

export function PaymentInstructionsCard({
  method,
  payment,
  amountDzd,
  orderReference,
}: PaymentInstructionsCardProps) {
  const { baridimobRip: ripValue, ccpAccount, ccpKey } = payment
  if (method === 'baridimob' ? !ripValue : !ccpAccount || !ccpKey)
    return <Alert tone="warning">بيانات الدفع غير متاحة حاليًا. تواصل مع الدعم قبل التحويل.</Alert>

  return (
    <div className="space-y-4 rounded-card border-2 border-border bg-surface-soft p-4">
      {method === 'baridimob' ? (
        <>
          <h3 className="text-[18px] font-bold text-text">
            الطريقة الأولى: الدفع السريع عبر تطبيق بريدي موب (<bdi dir="ltr">BaridiMob</bdi>)
          </h3>
          <div className="space-y-2">
            <CopyableFieldRow
              label="رقم الـ RIP / RIB"
              value={ripValue}
              copyLabel="نسخ رقم الـ RIP لبريدي موب"
            />
            {amountDzd ? <StaticInfoRow label="المبلغ المطلوب" value={`${amountDzd} دج`} /> : null}
            {orderReference ? (
              <CopyableFieldRow
                label="مرجع طلبك (أضفه في الملاحظة إن أمكن)"
                value={orderReference}
                copyLabel="نسخ مرجع الطلب"
              />
            ) : null}
          </div>
          <div className="space-y-2 rounded-control border-2 border-border bg-surface p-3.5 text-[16px] leading-8 text-text">
            <p className="font-bold">خطوات الدفع:</p>
            <ol className="list-decimal space-y-1.5 ps-6">
              <li>
                افتح تطبيق <bdi dir="ltr">BaridiMob</bdi> واختر تحويلات (
                <bdi dir="ltr">Virements</bdi>) ثم إجراء تحويل جديد.
              </li>
              <li>
                انسخ رقم الـ <bdi dir="ltr">RIP</bdi> أعلاه وألصقه في خانة المستفيد، ثم أدخل المبلغ
                المطلوب بالضبط{amountDzd ? ` (${amountDzd} دج)` : ''}.
              </li>
              <li>
                أكّد العملية بإدخال رمز التحقق المرسل إليك عبر رسالة نصية (<bdi dir="ltr">SMS</bdi>).
              </li>
              <li>
                <strong>الاحتفاظ بالوصل:</strong> فور نجاح العملية، قم بتحميل وصل التحويل (
                <bdi dir="ltr">PDF</bdi>) من التطبيق أو من بريدك الإلكتروني، أو التقط لقطة شاشة (
                <bdi dir="ltr">Screenshot</bdi>) واضحة لصفحة تأكيد التحويل.
              </li>
            </ol>
          </div>
        </>
      ) : (
        <>
          <h3 className="text-[18px] font-bold text-text">
            الطريقة الثانية: الدفع عبر مكتب البريد (<bdi dir="ltr">CCP</bdi>)
          </h3>
          <div className="space-y-2">
            <CopyableFieldRow
              label="رقم الحساب (CCP)"
              value={ccpAccount}
              copyLabel="نسخ رقم حساب CCP"
            />
            <CopyableFieldRow label="المفتاح (Clé)" value={ccpKey} copyLabel="نسخ مفتاح CCP" />
            {payment.ccpHolderName ? (
              <StaticInfoRow
                label="الاسم واللقب (كما يظهر في الصك البريدي)"
                value={payment.ccpHolderName}
              />
            ) : (
              <Alert tone="warning">
                اسم صاحب الحساب البريدي قيد التثبيت في الإعدادات — تواصل مع الدعم لتأكيده قبل ملء
                الاستمارة البريدية.
              </Alert>
            )}
            {payment.ccpWilaya ? <StaticInfoRow label="الولاية" value={payment.ccpWilaya} /> : null}
            {amountDzd ? <StaticInfoRow label="المبلغ المطلوب" value={`${amountDzd} دج`} /> : null}
            {orderReference ? (
              <CopyableFieldRow
                label="مرجع الطلب (اكتبه بالقلم على الوصل الورقي)"
                value={orderReference}
                copyLabel="نسخ مرجع الطلب"
              />
            ) : null}
          </div>
          <div className="space-y-2 rounded-control border-2 border-border bg-surface p-3.5 text-[16px] leading-8 text-text">
            <p className="font-bold">خطوات الدفع:</p>
            <ol className="list-decimal space-y-1.5 ps-6">
              <li>توجّه إلى أقرب مكتب بريد واملأ استمارة الدفع البريدي بالمعلومات الموضحة أعلاه.</li>
              <li>بعد تسليم المبلغ، سيمنحك الموظف وصل الدفع الورقي مختوماً.</li>
              <li>
                <strong>الاحتفاظ بالوصل:</strong> اكتب مرجع الطلب
                {orderReference ? (
                  <>
                    {' '}
                    (<bdi dir="ltr">{orderReference}</bdi>)
                  </>
                ) : null}{' '}
                بقلم جاف على الوصل، ثم صوّره بهاتفك في إضاءة جيدة بحيث تكون جميع البيانات مقروءة،
                واحتفظ بالوصل الورقي إلى غاية تأكيد طلبك.
              </li>
            </ol>
          </div>
        </>
      )}

      {payment.instructionsAr ? (
        <p className="rounded-control border-2 border-border bg-surface p-3 text-[15px] leading-7 text-text">
          {payment.instructionsAr}
        </p>
      ) : null}
    </div>
  )
}
