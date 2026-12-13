import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import { type ReactNode, useEffect } from 'react'
import { BrandMark } from '#/components/layout/Brand'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        name: 'theme-color',
        content: '#315787',
      },
      {
        name: 'description',
        content:
          'دِراية — منصة العلوم الإسلامية لتلاميذ السنة الثالثة ثانوي المقبلين على بكالوريا الجزائر. افهمها. أجب بثقة.',
      },
      { title: 'دِراية — العلوم الإسلامية للبكالوريا' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'icon', type: 'image/png', href: '/favicon.png' },
      { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
  errorComponent: RootError,
})

function useServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    if (process.env.NODE_ENV !== 'production') return
    const register = () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }, [])
}

function RootDocument({ children }: { children: ReactNode }) {
  useServiceWorker()
  return (
    <html lang="ar" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-canvas text-text">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <BrandMark size={56} />
      <p className="mt-6 text-[15px] font-semibold text-muted">404</p>
      <h1 className="mt-1 text-[26px]">الصفحة غير موجودة</h1>
      <p className="mt-2 text-[17px] text-muted">الرابط الذي طلبته غير متاح أو تم نقله.</p>
      <Link
        to="/"
        className="mt-6 inline-flex h-[52px] items-center justify-center rounded-[8px] bg-primary px-6 text-[17px] font-semibold text-on-primary"
      >
        العودة إلى الرئيسية
      </Link>
    </main>
  )
}

function RootError({ error, reset }: { error: unknown; reset: () => void }) {
  const message = error instanceof Error ? error.message : 'UNKNOWN'
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <BrandMark size={56} />
      <h1 className="mt-6 text-[26px]">حدث خطأ غير متوقع</h1>
      <p className="mt-2 text-[17px] text-muted">
        تعذّر إكمال العملية. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.
      </p>
      <p
        dir="ltr"
        className="mt-3 max-w-full overflow-x-auto rounded-[8px] bg-surface-soft p-3 text-[15px] text-muted"
      >
        <bdi>{message}</bdi>
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-[52px] items-center justify-center rounded-[8px] bg-primary px-6 text-[17px] font-semibold text-on-primary"
        >
          إعادة المحاولة
        </button>
        <Link
          to="/"
          className="inline-flex h-[52px] items-center justify-center rounded-[8px] border-2 border-control-border px-6 text-[17px] font-semibold text-link"
        >
          الرئيسية
        </Link>
      </div>
    </main>
  )
}
