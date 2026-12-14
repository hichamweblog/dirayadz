import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button } from '#/components/ui/primitives'
import { cancelOrderFn } from '#/features/billing/server/billing.fns'
import { appErrorMessage } from '#/lib/errors'

export function CancelOrderButton({
  orderId,
  onCancelled,
}: {
  orderId: string
  onCancelled: () => void
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function cancelOrder() {
    setBusy(true)
    setError(null)
    let response: Awaited<ReturnType<typeof cancelOrderFn>>
    try {
      response = await cancelOrderFn({ data: { orderId } })
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
      setBusy(false)
      return
    }

    if (!response.ok) {
      setError(response.message)
      setBusy(false)
      return
    }

    setConfirming(false)
    onCancelled()
    try {
      await router.invalidate()
    } catch {
      setError('تم الإلغاء، لكن تعذّر تحديث حالة الطلب. أعد تحميل الصفحة.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      {confirming ? (
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">تأكيد إلغاء الطلب</legend>
          <Button size="sm" tone="danger" disabled={busy} onClick={() => void cancelOrder()}>
            {busy ? 'جارٍ الإلغاء…' : 'تأكيد الإلغاء'}
          </Button>
          <Button size="sm" tone="ghost" disabled={busy} onClick={() => setConfirming(false)}>
            تراجع
          </Button>
        </fieldset>
      ) : (
        <Button
          size="sm"
          tone="ghost"
          onClick={() => setConfirming(true)}
          aria-label="إلغاء طلب الاشتراك غير المدفوع"
        >
          إلغاء الطلب
        </Button>
      )}
      {error ? <Alert tone="danger">{error}</Alert> : null}
    </div>
  )
}
