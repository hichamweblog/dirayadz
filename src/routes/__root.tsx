import { TanStackDevtools } from '@tanstack/react-devtools'
import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'TanStack Start Starter',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      { rel: 'icon', href: 'data:,' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: RootNotFound,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <TanStackDevtools
          config={{
            position: 'bottom-right',
          }}
          plugins={[
            {
              name: 'Tanstack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}

function RootNotFound() {
  return (
    <main
      dir="rtl"
      className="flex min-h-screen flex-col items-center justify-center bg-[#FFFFFF] px-6 text-center text-[#122D52]"
    >
      <p className="text-sm font-semibold text-[#52647F]">404</p>
      <h1 className="mt-2 text-2xl font-bold">الصفحة غير موجودة</h1>
      <p className="mt-2 max-w-md text-base text-[#52647F]">
        الرابط الذي طلبته غير متاح أو تم نقله.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-[52px] items-center justify-center rounded-[8px] bg-[#315787] px-6 font-semibold text-white"
      >
        العودة إلى الرئيسية
      </Link>
    </main>
  )
}
