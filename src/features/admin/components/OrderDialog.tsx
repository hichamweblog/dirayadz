import { useEffect, useRef, useState } from 'react'
import { Button, Field, inputClass } from '#/components/ui/primitives'

const titles = {
  deliver: 'تأكيد التسليم وتفعيل الكود',
  reject: 'رفض الدفع',
  return: 'تأكيد الإرجاع وإبطال الكود',
}
export function OrderDialog({
  kind,
  reference,
  onCancel,
  onConfirm,
}: {
  kind: keyof typeof titles
  reference: string
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState('')
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const valid = kind === 'deliver' || reason.trim().length >= (kind === 'reject' ? 5 : 3)
  return (
    <dialog
      ref={ref}
      aria-labelledby="order-dialog-title"
      onCancel={onCancel}
      className="m-auto w-[min(92vw,440px)] rounded-card border-2 border-text p-5 text-text shadow-hard-lg backdrop:bg-text/40"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onConfirm(reason.trim())
        }}
      >
        <h2 id="order-dialog-title" className="text-xl">
          {titles[kind]}
        </h2>
        <p>
          الطلب <bdi>{reference}</bdi>
        </p>
        {kind === 'deliver' ? (
          <p>هل استلم العميل البطاقة ودفع المبلغ؟ سيصبح الكود قابلًا للتفعيل فور التأكيد.</p>
        ) : (
          <Field
            label={kind === 'reject' ? 'سبب الرفض الذي سيظهر للطالب' : 'سبب الإرجاع'}
            hint={kind === 'reject' ? '5 أحرف على الأقل' : '3 أحرف على الأقل'}
          >
            <textarea
              required
              maxLength={kind === 'reject' ? 500 : 300}
              className={inputClass}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          <Button tone="ghost" onClick={onCancel}>
            إلغاء
          </Button>
          <Button type="submit" disabled={!valid} tone={kind === 'deliver' ? 'primary' : 'danger'}>
            تأكيد
          </Button>
        </div>
      </form>
    </dialog>
  )
}
