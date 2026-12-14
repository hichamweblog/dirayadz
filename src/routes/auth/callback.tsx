import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { exchangeOAuthCodeFn } from '#/features/auth/server/auth.fns'

const callbackSearchSchema = z.object({
  code: z.string().optional(),
  error_description: z.string().optional(),
})

export const Route = createFileRoute('/auth/callback')({
  validateSearch: (search: Record<string, unknown>) => callbackSearchSchema.parse(search),
  component: AuthCallbackPage,
})

function AuthCallbackPage() {
  const { code, error_description } = Route.useSearch()
  const router = useRouter()
  const startedRef = useRef(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(
    error_description ? 'تعذّر تسجيل الدخول. أعد المحاولة من الصفحة الرئيسية.' : null,
  )

  useEffect(() => {
    if (startedRef.current || !code) return
    startedRef.current = true

    exchangeOAuthCodeFn({ data: { code } })
      .then((result) =>
        router.navigate({
          to: result.deviceStatus === 'limit' ? '/account/devices' : '/today',
          replace: true,
        }),
      )
      .catch(() => {
        setErrorMessage('تعذّر إتمام تسجيل الدخول. أعد المحاولة من الصفحة الرئيسية.')
      })
  }, [code, router])

  if (!code && !errorMessage) {
    return (
      <main dir="rtl" className="mx-auto max-w-md p-6">
        <p className="text-red-700">رابط التحقق غير مكتمل.</p>
      </main>
    )
  }

  return (
    <main dir="rtl" className="mx-auto max-w-md p-6">
      {errorMessage ? (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-800">
          <p className="font-semibold">فشل تسجيل الدخول</p>
          <p className="mt-1 text-[15px]">{errorMessage}</p>
        </div>
      ) : (
        <p className="text-slate-700">جارٍ إتمام تسجيل الدخول...</p>
      )}
    </main>
  )
}
