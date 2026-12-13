import { useId, useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import { submitReceiptFn } from '#/features/billing/server/billing.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'

export type PaymentInfo = {
  ccpAccount: string
  ccpKey: string
  baridimobPhone: string
  instructionsAr: string
}

export function ReceiptUploadForm({
  userId,
  orderId,
  reference,
  method,
  payment,
  isReupload = false,
  onUploaded,
}: {
  userId: string
  orderId: string
  reference: string
  method: 'ccp' | 'baridimob'
  payment: PaymentInfo
  isReupload?: boolean
  onUploaded: () => Promise<void> | void
}) {
  const formId = useId()
  const [transactionRef, setTransactionRef] = useState('')
  const [transactionAt, setTransactionAt] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!file || busy) return
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      const supabase = createSupabaseBrowserClient()
      const cleanName = file.name.replace(/[^\w.-]/g, '_')
      const path = `${userId}/${orderId}/${Date.now()}-${cleanName}`
      const { error: uploadError } = await supabase.storage
        .from('payment-receipts')
        .upload(path, file, { upsert: false, contentType: file.type || undefined })

      if (uploadError) {
        setError('تعذّر رفع الوصل. تحقق من حجم الملف ونوعه.')
        return
      }

      const isoAt = transactionAt ? new Date(transactionAt).toISOString() : undefined
      const response = await submitReceiptFn({
        data: {
          orderId,
          receiptPath: path,
          receiptMime: file.type || undefined,
          transactionRef: transactionRef.trim() || undefined,
          transactionAt: isoAt && !Number.isNaN(Date.parse(isoAt)) ? isoAt : undefined,
        },
      })

      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }

      setFile(null)
      setTransactionRef('')
      setTransactionAt('')
      setNotice('وصل الاستلام في المراجعة. سيظهر لك زر «تفعيل اشتراكي» بعد تأكيد التحويل.')
      await onUploaded()
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-3">
      <SectionTitle
        title={isReupload ? 'إعادة رفع وصل الدفع' : 'بيانات التحويل ورفع الوصل'}
        hint={`مرجع الطلب ${reference} — اكتبه بالقلم على الوصل الورقي قبل التصوير.`}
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

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        {method === 'baridimob' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="رقم العملية (BaridiMob)" hint="إن توفر في إشعار التحويل">
              <input
                id={`${formId}-txref`}
                name="transactionRef"
                dir="ltr"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className={inputClass}
                value={transactionRef}
                onChange={(event) => setTransactionRef(event.target.value)}
                placeholder="مثال: 1234567890"
              />
            </Field>
            <Field label="توقيت العملية" hint="اختياري">
              <input
                id={`${formId}-txat`}
                name="transactionAt"
                type="datetime-local"
                dir="ltr"
                className={inputClass}
                value={transactionAt}
                onChange={(event) => setTransactionAt(event.target.value)}
              />
            </Field>
          </div>
        ) : (
          <Field label="رقم العملية أو المرجع (اختياري)" hint="إن وجد على الوصل">
            <input
              id={`${formId}-txref`}
              name="transactionRef"
              dir="ltr"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className={inputClass}
              value={transactionRef}
              onChange={(event) => setTransactionRef(event.target.value)}
            />
          </Field>
        )}

        <label htmlFor={`${formId}-file`} className="block">
          <span className="mb-1 block text-[16px] font-semibold">صورة الوصل أو ملف PDF</span>
          <input
            id={`${formId}-file`}
            name="receipt"
            type="file"
            accept="image/*,application/pdf"
            disabled={busy}
            required
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block min-h-12 w-full rounded-[8px] border-2 border-control-border p-2 text-[16px]"
          />
        </label>

        {error ? <Alert tone="danger">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <Button type="submit" disabled={!file || busy}>
          {busy ? 'جارٍ رفع الوصل…' : isReupload ? 'إرسال الوصل الجديد' : 'إرسال الوصل للمراجعة'}
        </Button>
      </form>

      <p className="text-[15px] text-muted">
        الملف يُحفظ في مساحة خاصة، ولا يُرى إلا لك وللإدارة عبر رابط موقّع قصير الأجل.
      </p>
    </Card>
  )
}
