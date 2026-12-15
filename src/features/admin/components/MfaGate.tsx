import { useEffect, useState } from 'react'
import { Alert, Button, Card, Field, inputClass } from '#/components/ui/primitives'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'

type Factor = { id: string; status: string }

export function MfaGate({ onVerified }: { onVerified: () => void }) {
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void (async () => {
      const supabase = createSupabaseBrowserClient()
      const { data } = await supabase.auth.mfa.listFactors()
      setFactors(data?.totp ?? [])
    })()
  }, [])

  async function enroll() {
    setBusy(true)
    setError(null)
    const supabase = createSupabaseBrowserClient()
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
    setBusy(false)
    if (enrollError || !data) {
      setError('تعذّر بدء تفعيل المصادقة الثنائية. تأكد من تمكين TOTP في إعدادات Supabase.')
      return
    }
    setQr(data.totp.qr_code)
    setSecret(data.totp.secret)
    setFactors([{ id: data.id, status: 'unverified' }])
  }

  async function verify() {
    const factor = factors?.[0]
    if (!factor) return
    setBusy(true)
    setError(null)
    const supabase = createSupabaseBrowserClient()
    const { error: challengeError } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: code.trim(),
    })
    setBusy(false)
    if (challengeError) {
      setError('الكود غير صحيح أو انتهت صلاحيته. أعد المحاولة.')
      return
    }
    onVerified()
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Card className="space-y-3">
        <h1 className="text-[24px]">التحقق بخطوتين مطلوب</h1>
        <p className="text-[16px] leading-8 text-muted">
          لوحة الإدارة محمية بمصادقة <bdi>TOTP</bdi>. أدخل الرمز من تطبيق المصادقة، أو فعّل المصادقة
          لأول مرة.
        </p>

        {factors === null ? <p className="text-[15px] text-muted">جارٍ التحميل…</p> : null}

        {factors !== null && factors.length === 0 ? (
          <Button onClick={() => void enroll()} disabled={busy}>
            {busy ? 'جارٍ التحضير…' : 'تفعيل المصادقة الثنائية'}
          </Button>
        ) : null}

        {qr ? (
          <div className="space-y-2">
            <p className="text-[16px] font-semibold">امسح الرمز بتطبيق المصادقة</p>
            <img
              src={qr}
              alt="رمز QR لتفعيل المصادقة الثنائية"
              className="h-44 w-44 rounded-control border-2 border-border"
            />
            {secret ? (
              <p className="text-[15px] text-muted">
                أو أدخل المفتاح يدوياً: <bdi dir="ltr">{secret}</bdi>
              </p>
            ) : null}
          </div>
        ) : null}

        {factors !== null && factors.length > 0 ? (
          <div className="space-y-3">
            <Field label="كود التحقق (6 أرقام)">
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                className={inputClass}
                maxLength={6}
              />
            </Field>
            <Button onClick={() => void verify()} disabled={busy || code.trim().length !== 6}>
              {busy ? 'جارٍ التحقق…' : 'تأكيد الكود'}
            </Button>
          </div>
        ) : null}

        {error ? <Alert tone="danger">{error}</Alert> : null}
      </Card>
      <p className="text-[15px] leading-7 text-muted">
        بعد التحقق تُعاد توجيهك للوحة الإدارة. العمليات الحساسة (الموافقة على الدفع، تأكيد التسليم،
        توليد الأكواد) تتحقق من مستوى <bdi dir="ltr">aal2</bdi> على الخادم في كل مرة.
      </p>
    </div>
  )
}
