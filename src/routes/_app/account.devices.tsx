import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Button, Card, SectionTitle } from '#/components/ui/primitives'
import { signOutLocalFn } from '#/features/auth/server/auth.fns'
import { DevicesPanel } from '#/features/devices/components/DevicesPanel'
import { listDevicesFn } from '#/features/devices/server/devices.fns'

export const Route = createFileRoute('/_app/account/devices')({
  loader: () => listDevicesFn(),
  component: DevicesPage,
})

function DevicesPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    await signOutLocalFn({ data: undefined })
    await router.navigate({ to: '/' })
  }

  return (
    <div className="space-y-5">
      <Link to="/account" className="text-[15px] font-semibold text-link underline">
        حسابي
      </Link>
      <header>
        <h1 className="text-[27px]">الأجهزة</h1>
        <p className="mt-1 text-[17px] text-muted">
          يسمح الحساب بأربعة أجهزة مسجّلة. لا يطرد النظام أقدم جهاز تلقائياً: عند الجهاز الخامس تختار
          أنت أي جهاز يُزال.
        </p>
      </header>

      {!result.ok ? (
        <div className="space-y-4">
          <Alert tone="warning" title="تعذّر تحميل الأجهزة">
            {result.message}
          </Alert>
          <Button tone="danger" disabled={signingOut} onClick={() => void handleSignOut()}>
            {signingOut ? 'جارٍ الخروج…' : 'تسجيل الخروج لإعادة الدخول'}
          </Button>
        </div>
      ) : (
        <>
          <Card>
            <SectionTitle title="الأجهزة المسجّلة" hint={`${result.data.devices.length} من 4`} />
            <DevicesPanel
              devices={result.data.devices}
              currentDeviceId={result.data.currentDeviceId}
            />
          </Card>
          <p className="text-[15px] leading-7 text-muted">
            لا نجمع بصمة عتادية. نحتفظ بمعرّف جلسة عشوائي واسم وصفي وآخر نشاط. إزالة الجهاز تُبطل
            صلاحيته على الخادم فوراً.
          </p>
        </>
      )}
    </div>
  )
}
