import { useEffect, useId, useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import {
  MAX_RECEIPT_BYTES,
  normalizeTransactionRef,
  type PaymentInfo,
} from '#/features/billing/logic/receipt'
import { submitReceiptFn } from '#/features/billing/server/billing.fns'
import { SUPPORT_LINKS } from '#/lib/env'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'
import { PaymentInstructionsCard } from './PaymentInstructionsCard'

export function ReceiptUploadForm({
  userId,
  orderId,
  reference,
  method,
  payment,
  amountDzd,
  isReupload = false,
  onUploaded,
}: {
  userId: string
  orderId: string
  reference: string
  method: 'ccp' | 'baridimob'
  payment: PaymentInfo
  amountDzd?: number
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
  const draftKey = `diraya:receipt-draft:${orderId}`

  useEffect(() => {
    try {
      const rawDraft = sessionStorage.getItem(draftKey)
      if (!rawDraft) return
      const draft = JSON.parse(rawDraft) as {
        transactionRef?: unknown
        transactionAt?: unknown
      }
      if (typeof draft.transactionRef === 'string') setTransactionRef(draft.transactionRef)
      if (typeof draft.transactionAt === 'string') setTransactionAt(draft.transactionAt)
    } catch {
      try {
        sessionStorage.removeItem(draftKey)
      } catch {
        // Storage can be unavailable in private or restricted browser contexts.
      }
    }
  }, [draftKey])

  useEffect(() => {
    try {
      if (!transactionRef && !transactionAt) {
        sessionStorage.removeItem(draftKey)
        return
      }
      sessionStorage.setItem(draftKey, JSON.stringify({ transactionRef, transactionAt }))
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }, [draftKey, transactionAt, transactionRef])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!file || busy) return

    if (file.size > MAX_RECEIPT_BYTES) {
      setError('حجم الملف يتجاوز 8 ميجابايت. ارفع ملف PDF الأصلي أو صورة أوضح بحجم أصغر.')
      return
    }

    const normalizedRef = normalizeTransactionRef(transactionRef)
    if (method === 'baridimob' && (!normalizedRef || normalizedRef.length < 6)) {
      setError('أدخل رقم العملية الظاهر في وصل بريدي موب (6 أحرف/أرقام على الأقل).')
      return
    }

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
        setError('تعذّر رفع الوصل. تحقق من صيغة الملف (صورة أو PDF) وحجمه (حتى 8 ميجابايت).')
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
        setError(response.message || appErrorMessage(response.code as AppErrorCode))
        return
      }

      setFile(null)
      setTransactionRef('')
      setTransactionAt('')
      sessionStorage.removeItem(draftKey)
      setNotice('تم إرسال الطلب بنجاح! ستتم مراجعة الوصل وتفعيل اشتراكك خلال 2 إلى 24 ساعة.')
      await onUploaded()
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-4">
      <SectionTitle
        title={isReupload ? 'إعادة إرفاق وصل الدفع' : 'خطوة التأكيد: إرفاق وصل الدفع'}
        hint={`مرجع الطلب ${reference} — احفظ المرجع معك حتى تفعيل اشتراكك.`}
      />

      <PaymentInstructionsCard
        method={method}
        payment={payment}
        amountDzd={amountDzd}
        orderReference={reference}
      />

      <Alert tone="warning" title="شروط قبول الوصل وحماية حسابك">
        <ul className="list-disc space-y-1 ps-5 text-[15px] leading-7">
          <li>
            تأكد من أن الوصل يُظهر بوضوح: <strong>المبلغ</strong>، <strong>التاريخ والوقت</strong>، و
            <strong>رقم العملية</strong> دون قص أو تشويش.
          </li>
          <li>
            لا تقم بتعديل أو قص صورة وصل <bdi dir="ltr">BaridiMob</bdi>؛ يُفضَّل رفع ملف{' '}
            <bdi dir="ltr">PDF</bdi> الأصلي كما صدر من التطبيق.
          </li>
          <li>المراجعة وتفعيل الطلب تتم خلال 2 إلى 24 ساعة بعد مطابقة التحويل.</li>
        </ul>
      </Alert>

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        {method === 'baridimob' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="رقم العملية في وصل BaridiMob *"
              hint="إلزامي لتسريع المطابقة ومنع التكرار"
            >
              <input
                id={`${formId}-txref`}
                name="transactionRef"
                dir="ltr"
                required
                minLength={6}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className={inputClass}
                value={transactionRef}
                onChange={(event) => setTransactionRef(event.target.value)}
                placeholder="مثال: 20261214123456"
              />
            </Field>
            <Field label="تاريخ وتوقيت العملية" hint="كما يظهر في الوصل (اختياري)">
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="رقم العملية أو الختم البريدي (اختياري)" hint="إن ظهر بوضوح على الوصل">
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
            <Field label="تاريخ وتوقيت الدفع (اختياري)">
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
        )}

        <label htmlFor={`${formId}-file`} className="block">
          <span className="mb-1 block text-[16px] font-semibold">
            إرفاق وصل الدفع (صورة أو ملف <bdi dir="ltr">PDF</bdi>)
          </span>
          <input
            id={`${formId}-file`}
            name="receipt"
            type="file"
            accept="image/*,.pdf,application/pdf"
            disabled={busy}
            required
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block min-h-12 w-full rounded-control border-2 border-control-border bg-surface p-2 text-[16px]"
          />
        </label>

        {error ? <Alert tone="danger">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <Button type="submit" disabled={!file || busy} className="min-h-12 w-full sm:w-auto">
          {busy ? 'جارٍ رفع وفحص الوصل…' : isReupload ? 'إعادة إرسال الطلب' : 'إرسال الطلب'}
        </Button>
      </form>

      <p className="text-[15px] leading-7 text-muted">
        في حال واجهتك أي مشكلة أثناء التحويل، تواصل معنا عبر{' '}
        {SUPPORT_LINKS.telegram ? (
          <>
            <a
              href={SUPPORT_LINKS.telegram}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-link underline"
            >
              تيليغرام
            </a>{' '}
            أو عبر{' '}
          </>
        ) : null}
        {SUPPORT_LINKS.email ? (
          <a href={`mailto:${SUPPORT_LINKS.email}`} className="font-semibold text-link underline">
            البريد الإلكتروني
          </a>
        ) : null}
        .
      </p>
    </Card>
  )
}
