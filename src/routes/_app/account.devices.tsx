import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Card, SectionTitle } from '#/components/ui/primitives'
import { DevicesPanel } from '#/features/devices/components/DevicesPanel'
import { listDevicesFn } from '#/features/devices/server/devices.fns'

export const Route = createFileRoute('/_app/account/devices')({
  loader: () => listDevicesFn(),
  component: DevicesPage,
})

function DevicesPage() {
  const result = Route.useLoaderData()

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
        <Alert tone="warning" title="تعذّر تحميل الأجهزة">
          {result.message}
        </Alert>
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
