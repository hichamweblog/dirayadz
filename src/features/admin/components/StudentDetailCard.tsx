import { useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import {
  adminRevokeAllDevicesFn,
  adminRevokeDeviceFn,
  adminSetSuspensionFn,
} from '#/features/admin/server/students.fns'
import { ORDER_STATUS_LABELS } from '#/features/billing/logic/order'
import { modes } from '#/features/learning/logic/path'
import { formatArabicDate, formatArabicDateTime } from '#/lib/dates'

export type StudentDetailsPayload = {
  profile: {
    id: string
    email: string
    full_name: string | null
    is_suspended: boolean
    suspended_reason: string | null
    created_at: string
  }
  subscriptions: {
    id: string
    season_id: string
    source: string
    starts_at: string
    ends_at: string
    is_active: boolean
    created_at: string
  }[]
  orders: {
    id: string
    reference: string
    payment_method: string
    status: string
    amount_dzd: number
    delivery_fee_dzd: number
    created_at: string
    rejection_reason: string | null
  }[]
  devices: {
    id: string
    label: string
    user_agent: string | null
    last_seen_at: string
    created_at: string
    revoked_at: string | null
  }[]
  reportsCount: number
  progress: {
    unit_id: string
    last_seen_at: string | null
    last_tab: keyof typeof modes
    reading_completed_at: string | null
  }[]
}

export function StudentDetailCard({
  details,
  onReload,
}: {
  details: StudentDetailsPayload
  onReload: () => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const activeDevices = details.devices.filter((d) => !d.revoked_at)

  async function runAction(
    fn: () => Promise<{ ok: boolean; message?: string }>,
    successMsg: string,
  ) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fn()
      if (!response.ok) {
        setError(response.message ?? 'تعذّر تنفيذ الإجراء')
        return
      }
      setNotice(successMsg)
      setReason('')
      await onReload()
    } catch {
      setError('تعذّر تأكيد نتيجة الإجراء. حدّث ملف الطالب قبل إعادة المحاولة.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-4">
      <SectionTitle
        title={details.profile.full_name ?? details.profile.email}
        hint={
          <>
            <bdi className="break-all">{details.profile.email}</bdi> · البلاغات:{' '}
            {details.reportsCount} · تاريخ التسجيل: {formatArabicDate(details.profile.created_at)}
          </>
        }
        action={
          details.profile.is_suspended ? (
            <Badge tone="danger">موقوف</Badge>
          ) : (
            <Badge tone="success">نشط</Badge>
          )
        }
      />

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <details>
        <summary className="py-3 font-semibold text-link">آخر الأنشطة عبر المواسم</summary>
        {details.progress.length === 0 && <p>لا نشاط مسجّل.</p>}
        {details.progress.map((p) => (
          <p key={`${p.unit_id}:${p.last_seen_at}`}>
            <bdi>{p.unit_id}</bdi> · {modes[p.last_tab]} ·{' '}
            {p.last_seen_at && formatArabicDateTime(p.last_seen_at)}
            {p.reading_completed_at ? ' · تمت القراءة' : ''}
          </p>
        ))}
      </details>

      {details.profile.is_suspended && details.profile.suspended_reason ? (
        <Alert tone="warning" title="سبب الإيقاف">
          {details.profile.suspended_reason}
        </Alert>
      ) : null}

      <div className="space-y-2">
        <p className="text-[16px] font-semibold">الاشتراكات ({details.subscriptions.length})</p>
        {details.subscriptions.length === 0 ? (
          <p className="text-[15px] text-muted">لا يوجد اشتراك.</p>
        ) : (
          <ul className="space-y-1 text-[15px]">
            {details.subscriptions.map((sub) => (
              <li key={sub.id} className="flex flex-wrap items-center gap-2">
                <Badge tone={sub.is_active ? 'success' : 'neutral'}>
                  {sub.is_active ? 'نشط' : 'منتهٍ'}
                </Badge>
                <span>
                  المصدر: {sub.source} · ينتهي {formatArabicDate(sub.ends_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[16px] font-semibold">الأجهزة النشطة ({activeDevices.length} / 4)</p>
          {activeDevices.length > 0 ? (
            <Button
              size="sm"
              tone="danger"
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => adminRevokeAllDevicesFn({ data: { userId: details.profile.id } }),
                  'تم إنهاء جميع أجهزة الطالب.',
                )
              }
            >
              إبطال كل الأجهزة
            </Button>
          ) : null}
        </div>
        <ul className="divide-y divide-border-soft">
          {details.devices.map((device) => (
            <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="text-[15px] font-semibold">
                  {device.label}{' '}
                  {device.revoked_at ? (
                    <Badge tone="danger">مبطل</Badge>
                  ) : (
                    <Badge tone="success">نشط</Badge>
                  )}
                </p>
                <p className="text-[15px] text-muted">
                  آخر نشاط: {formatArabicDateTime(device.last_seen_at)}
                </p>
              </div>
              {!device.revoked_at ? (
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        adminRevokeDeviceFn({
                          data: { userId: details.profile.id, deviceId: device.id },
                        }),
                      'تم إبطال الجهاز.',
                    )
                  }
                >
                  إبطال الجهاز
                </Button>
              ) : null}
            </li>
          ))}
          {details.devices.length === 0 ? (
            <li className="py-2 text-[15px] text-muted">لا توجد أجهزة مسجلة.</li>
          ) : null}
        </ul>
      </div>

      <div className="space-y-2">
        <p className="text-[16px] font-semibold">الطلبات ({details.orders.length})</p>
        <ul className="divide-y divide-border-soft">
          {details.orders.map((order) => (
            <li
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]"
            >
              <span>
                <bdi dir="ltr">{order.reference}</bdi> · {order.payment_method} ·{' '}
                {order.amount_dzd + order.delivery_fee_dzd} دج
              </span>
              <Badge>{ORDER_STATUS_LABELS[order.status] ?? order.status}</Badge>
            </li>
          ))}
          {details.orders.length === 0 ? (
            <li className="py-2 text-[15px] text-muted">لا توجد طلبات.</li>
          ) : null}
        </ul>
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <p className="text-[16px] font-semibold">إجراء إداري على الحساب</p>
        {details.profile.is_suspended ? (
          <Button
            tone="secondary"
            disabled={busy}
            onClick={() =>
              void runAction(
                () =>
                  adminSetSuspensionFn({ data: { userId: details.profile.id, suspend: false } }),
                'تمت إعادة تفعيل الحساب.',
              )
            }
          >
            إلغاء الإيقاف
          </Button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className={inputClass}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="سبب موثّق لإيقاف الحساب..."
            />
            <Button
              tone="danger"
              disabled={busy || reason.trim().length < 4}
              onClick={() =>
                void runAction(
                  () =>
                    adminSetSuspensionFn({
                      data: { userId: details.profile.id, suspend: true, reason: reason.trim() },
                    }),
                  'تم إيقاف الحساب وتوثيق السبب في السجل.',
                )
              }
            >
              إيقاف الحساب
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
