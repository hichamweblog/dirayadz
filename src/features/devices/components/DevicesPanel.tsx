import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState, inputClass } from '#/components/ui/primitives'
import { afterLogin } from '#/features/auth/logic/checkout-intent'
import { registerThisDeviceFn } from '#/features/auth/server/auth.fns'
import { describeUserAgent } from '#/features/devices/logic/device-label'
import {
  renameDeviceFn,
  revokeAllDevicesFn,
  revokeDeviceFn,
} from '#/features/devices/server/devices.fns'
import { type AppErrorCode, appErrorMessage } from '#/lib/errors'

type Device = {
  id: string
  label: string
  user_agent: string | null
  last_seen_at: string
  created_at: string
}

export function DevicesPanel({
  devices,
  currentDeviceId,
}: {
  devices: Device[]
  currentDeviceId: string | null
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null)

  const atLimit = devices.length >= 4

  async function run(
    action: () => Promise<{ ok: true } | { ok: false; message: string }>,
    id: string,
  ) {
    setBusy(id)
    setError(null)
    setNotice(null)
    const result = await action()
    if (!result.ok) setError(result.message)
    setBusy(null)
    await router.invalidate()
  }

  async function register() {
    setBusy('register')
    setError(null)
    setNotice(null)
    const result = await registerThisDeviceFn({ data: undefined })
    setBusy(null)
    if (!result.ok) {
      setError(appErrorMessage(result.code as AppErrorCode))
      return
    }
    setNotice('تم تسجيل هذا الجهاز بنجاح.')
    await router.invalidate()
    if (afterLogin() === '/account/subscription')
      await router.navigate({ to: '/account/subscription' })
  }

  return (
    <div className="space-y-4">
      {!currentDeviceId ? (
        <Card className="space-y-3 border-warning/40 bg-warning-soft/40">
          <Alert tone="warning" title="هذا الجهاز غير مسجّل">
            {atLimit
              ? 'بلغت الحد الأقصى (4 أجهزة). اختر جهازاً قديماً من القائمة أدناه وأزله، ثم سجّل هذا الجهاز.'
              : 'سجّل هذا الجهاز لتتمكن من متابعة الدروس والمراجعة من هنا.'}
          </Alert>
          <Button onClick={() => void register()} disabled={busy !== null || atLimit}>
            {busy === 'register' ? 'جارٍ التسجيل…' : 'تسجيل هذا الجهاز'}
          </Button>
        </Card>
      ) : null}

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {devices.length === 0 ? (
        <EmptyState title="لا توجد أجهزة" description="سجّل هذا الجهاز للبدء." />
      ) : (
        <ul className="space-y-3">
          {devices.map((device) => {
            const isCurrent = device.id === currentDeviceId
            const uaHint = describeUserAgent(device.user_agent)
            return (
              <li key={device.id}>
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[18px] font-semibold">
                        {device.label} {isCurrent ? <Badge tone="success">هذا الجهاز</Badge> : null}
                      </p>
                      {uaHint && uaHint !== device.label ? (
                        <p className="mt-0.5 text-[15px] text-muted">{uaHint}</p>
                      ) : null}
                      <p className="mt-1 text-[15px] text-muted">
                        آخر نشاط:{' '}
                        {new Date(device.last_seen_at).toLocaleString('ar-DZ', {
                          numberingSystem: 'latn',
                        })}
                      </p>
                    </div>
                    <Badge>{device.id.slice(0, 8)}</Badge>
                  </div>

                  {editing === device.id ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={label}
                        onChange={(event) => setLabel(event.target.value)}
                        className={inputClass}
                        placeholder="اسم الجهاز"
                        aria-label="اسم الجهاز"
                      />
                      <Button
                        size="sm"
                        disabled={busy !== null || label.trim().length < 2}
                        onClick={() =>
                          void run(async () => {
                            const response = await renameDeviceFn({
                              data: { deviceId: device.id, label },
                            })
                            if (response.ok) setEditing(null)
                            return response
                          }, device.id)
                        }
                      >
                        حفظ
                      </Button>
                      <Button size="sm" tone="ghost" onClick={() => setEditing(null)}>
                        إلغاء
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        tone="secondary"
                        onClick={() => {
                          setEditing(device.id)
                          setLabel(device.label)
                        }}
                      >
                        إعادة تسمية
                      </Button>
                      {pendingRemoval === device.id ? (
                        <>
                          <Button
                            size="sm"
                            tone="danger"
                            disabled={busy !== null}
                            onClick={() =>
                              void run(async () => {
                                const response = await revokeDeviceFn({
                                  data: { deviceId: device.id },
                                })
                                setPendingRemoval(null)
                                if (response.ok) {
                                  setNotice(
                                    currentDeviceId
                                      ? 'أُزيل الجهاز من حسابك.'
                                      : 'أُزيل الجهاز القديم. يمكنك الآن تسجيل هذا الجهاز.',
                                  )
                                }
                                return response
                              }, device.id)
                            }
                          >
                            تأكيد الإزالة
                          </Button>
                          <Button size="sm" tone="ghost" onClick={() => setPendingRemoval(null)}>
                            تراجع
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" tone="ghost" onClick={() => setPendingRemoval(device.id)}>
                          إزالة الجهاز
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <Card className="space-y-2">
        <p className="text-[17px] font-semibold">تسجيل الخروج من جميع الأجهزة</p>
        <p className="text-[15px] text-muted">
          يُبطل هذا الإجراء كل الأجهزة المسجّلة وينهي الجلسات. ستُطلب منك إعادة تسجيل الدخول.
        </p>
        <Button
          tone="danger"
          disabled={busy !== null}
          onClick={() =>
            void run(async () => {
              const response = await revokeAllDevicesFn({ data: undefined })
              if (response.ok) window.location.href = '/'
              return response
            }, 'all')
          }
        >
          إنهاء كل الجلسات
        </Button>
      </Card>
    </div>
  )
}
