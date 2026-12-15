import { useState } from 'react'
import { rememberCheckout } from '../logic/checkout-intent'

export function useGoogleSignIn() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start(checkout: boolean) {
    rememberCheckout(checkout)
    setError(null)
    setLoading(true)
    try {
      const { createSupabaseBrowserClient } = await import('#/lib/supabase/client')
      const supabase = createSupabaseBrowserClient()
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (oauthError) {
        setError('تعذّر بدء تسجيل الدخول بجوجل. أعد المحاولة.')
        setLoading(false)
      }
    } catch {
      setError('تعذّر الاتصال بخدمة تسجيل الدخول.')
      setLoading(false)
    }
  }

  return { signIn: () => start(false), subscribe: () => start(true), loading, error }
}
