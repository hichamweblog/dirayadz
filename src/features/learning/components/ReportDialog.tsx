import { useState } from 'react'
import { FlagIcon } from '#/components/layout/icons'
import { Alert, Button, Field, inputClass } from '#/components/ui/primitives'
import { submitContentReportFn } from '#/features/learning/server/reports.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'

const KINDS = [
  { value: 'scientific', label: 'خطأ علمي' },
  { value: 'quran_hadith', label: 'خطأ في آية أو حديث أو تشكيل' },
  { value: 'linguistic', label: 'خطأ لغوي' },
  { value: 'question_answer', label: 'خطأ في سؤال أو إجابة' },
  { value: 'technical', label: 'مشكلة تقنية' },
  { value: 'suggestion', label: 'اقتراح تحسين' },
] as const

export function ReportDialog({
  unitId,
  tab,
  itemId,
}: {
  unitId: string
  tab: 'lesson' | 'review' | 'practice' | 'exam'
  itemId?: string | null
}) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('scientific')
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function send() {
    setState('sending')
    setError(null)
    try {
      const response = await submitContentReportFn({
        data: { unitId, tab, itemId: itemId ?? null, kind, message },
      })
      if (!response.ok) {
        setError(appErrorMessage(response.code as AppErrorCode))
        setState('idle')
        return
      }
      setState('sent')
      setMessage('')
    } catch {
      setError(appErrorMessage('DATABASE_UNAVAILABLE'))
      setState('idle')
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="inline-flex min-h-12 items-center gap-2 rounded-control border-2 border-text bg-surface px-3 text-[15px] font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
      >
        <FlagIcon className="h-4 w-4" /> الإبلاغ عن خطأ
      </button>

      {open ? (
        <div className="mt-3 space-y-3 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm">
          <p className="text-[15px] text-muted">
            يُرفق البلاغ تلقائياً بالوحدة والتبويب الحالي حتى يصل إلى لوحة المراجعة.
          </p>
          <Field label="نوع البلاغ">
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as (typeof KINDS)[number]['value'])}
              className={inputClass}
            >
              {KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="التفصيل" hint="10 أحرف على الأقل. لا تُدرج بيانات شخصية غير لازمة.">
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              className={inputClass}
            />
          </Field>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {state === 'sent' ? (
            <Alert tone="success">وصل بلاغك. شكراً لمساعدتك في تدقيق المحتوى.</Alert>
          ) : null}
          <Button
            onClick={() => void send()}
            disabled={state === 'sending' || message.trim().length < 10}
          >
            {state === 'sending' ? 'جارٍ الإرسال…' : 'إرسال البلاغ'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
