import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import { redeemCodeFn } from '#/features/billing/server/billing.fns'
import { formatArabicDate } from '#/lib/dates'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'

export function RedeemCode() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [endsAt, setEndsAt] = useState<string | null>(null)

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const response = await redeemCodeFn({ data: { code } })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        return
      }
      setEndsAt(response.data.endsAt)
      setCode('')
      await router.invalidate()
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-3">
      <SectionTitle title="تفعيل بكود" hint="كود بطاقة الدفع عند الاستلام أو كود مهدى." />
      {endsAt ? (
        <Alert tone="success" title="تم تفعيل الاشتراك">
          الاشتراك صالح حتى {formatArabicDate(endsAt)}.
        </Alert>
      ) : null}
      <Field label="الكود" hint="صيغة الكود: DRY-XXXX-XXXX-XXXX">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className={inputClass}
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          placeholder="DRY-XXXX-XXXX-XXXX"
        />
      </Field>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Button disabled={busy || code.trim().length < 8} onClick={() => void submit()}>
        {busy ? 'جارٍ التفعيل…' : 'تفعيل الاشتراك'}
      </Button>
      <p className="text-[15px] leading-7 text-muted">
        يُتحقق من الكود على الخادم ولا يُخزّن كنص صريح. لا يمكن استعمال الكود مرتين، ولا إنشاء اشتراكين
        لنفس الموسم.
      </p>
    </Card>
  )
}
