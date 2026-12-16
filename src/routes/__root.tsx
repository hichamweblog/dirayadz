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
        content: '#2F55E0',
      },
      {
        name: 'description',
        content:
          'دِراية: من الحفظ إلى الإجابة المنهجية. دروس العلوم الإسلامية للبكالوريا: تفهم المعنى، تحفظ الدرس، وتتعلّم منهجية الإجابة خطوة بخطوة.',
      },
      { title: 'دِراية — من الحفظ إلى الإجابة المنهجية' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Tajawal:wght@700;800&family=Readex+Pro:wght@400;500;600&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon.png' },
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
        className="mt-6 inline-flex h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-6 text-[17px] font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
      >
        العودة إلى الرئيسية
      </Link>
    </main>
  )
}

function RootError({ reset }: { error: unknown; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <BrandMark size={56} />
      <h1 className="mt-6 text-[26px]">حدث خطأ غير متوقع</h1>
      <p className="mt-2 text-[17px] text-muted">
        تعذّر إكمال العملية. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-6 text-[17px] font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
        >
          إعادة المحاولة
        </button>
        <Link
          to="/"
          className="inline-flex h-[52px] items-center justify-center rounded-control border-2 border-text bg-surface px-6 text-[17px] font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
        >
          الرئيسية
        </Link>
      </div>
    </main>
  )
}
