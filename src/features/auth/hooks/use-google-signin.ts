import { useState } from 'react'
import { createSupabaseBrowserClient } from '#/lib/supabase/client'

export function useGoogleSignIn() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function signIn() {
    setError(null)
    setLoading(true)
    try {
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

  return { signIn, loading, error }
}
