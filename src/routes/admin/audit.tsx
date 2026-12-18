import { createFileRoute, Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Card,
  Field,
  inputClass,
  ProgressBar,
  SectionTitle,
} from '#/components/ui/primitives'
import { Pagination } from '#/features/admin/components/Pagination'
import { pageSize } from '#/features/admin/logic/queues'
import { getAdminAnalyticsFn, getAdminAuditFn } from '#/features/admin/server/audit.fns'
import { formatArabicDateTime } from '#/lib/dates'

export const Route = createFileRoute('/admin/audit')({
  loader: async () => {
    const [audit, analytics] = await Promise.all([
      getAdminAuditFn({ data: { days: 30 } }),
      getAdminAnalyticsFn({ data: { days: 30 } }),
    ])
    return { audit, analytics }
  },
  component: AdminAuditPage,
})

const ORDER_STATUS_LABELS: Record<string, string> = {
  awaiting_payment: 'بانتظار الدفع',
  pending_review: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
}

const ACTION_LABELS: Record<string, string> = {
  'voucher.batch_created': 'إنشاء دفعة أكواد',
  'unit.created': 'إنشاء وحدة جديدة',
  'unit.updated': 'تعديل بيانات وحدة',
  'report.status_updated': 'تحديث حالة بلاغ',
  'season.updated': 'تحديث الموسم',
  'plan.updated': 'تحديث الخطة والسعر',
  'payment_settings.updated': 'تحديث بيانات الدفع',
  'content.create': 'إضافة محتوى',
  'content.update': 'تعديل محتوى',
  'content.delete': 'حذف محتوى',
  'content.restore': 'استعادة محتوى',
  'payment.approved': 'قبول طلب دفع',
  'payment.rejected': 'رفض طلب دفع',
  'cod.voucher_reserved': 'حجز كود لشحنة',
  'cod.delivered_and_activated': 'تأكيد التسليم وتفعيل الكود',
  'cod.returned_and_revoked': 'تأكيد الإرجاع وإلغاء الكود',
  'student.device_revoked': 'إبطال جهاز طالب',
  'student.all_devices_revoked': 'إبطال كل أجهزة طالب',
  'student.suspended': 'إيقاف حساب طالب',
  'student.unsuspended': 'إلغاء إيقاف طالب',
}

const ORDER_STATUS_TONES: Record<string, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  awaiting_payment: 'neutral',
  pending_review: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action.replaceAll('.', ' · ').replaceAll('_', ' ')
}

function AdminAuditPage() {
  const initial = Route.useLoaderData()
  const [days, setDays] = useState<7 | 30 | 90>(30)
  const [logs, setLogs] = useState(() => (initial.audit.ok ? initial.audit.data.logs : []))
  const [analytics, setAnalytics] = useState(() =>
    initial.analytics.ok ? initial.analytics.data : null,
  )
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState<string | null>(() => {
    if (!initial.audit.ok) return initial.audit.message
    if (!initial.analytics.ok) return initial.analytics.message
    return null
  })
  const [busy, setBusy] = useState(false)

  const visibleLogs = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase('ar-DZ')
    if (!query) return logs
    return logs.filter((log) =>
      [
        log.action,
        actionLabel(log.action),
        log.entity_table,
        log.entity_id,
        log.actorName,
        log.actorEmail,
      ]
        .filter(Boolean)
        .some((value) => value?.toLocaleLowerCase('ar-DZ').includes(query)),
    )
  }, [filter, logs])

  async function changeRange(next: 7 | 30 | 90) {
    if (next === days || busy) return
    const previous = days
    setDays(next)
    setBusy(true)
    setError(null)
    try {
      const [auditResult, analyticsResult] = await Promise.all([
        getAdminAuditFn({ data: { days: next } }),
        getAdminAnalyticsFn({ data: { days: next } }),
      ])
      if (!auditResult.ok || !analyticsResult.ok) {
        setDays(previous)
        setError(
          !auditResult.ok
            ? auditResult.message
            : analyticsResult.ok
              ? null
              : analyticsResult.message,
        )
        return
      }
      setLogs(auditResult.data.logs)
      setAnalytics(analyticsResult.data)
    } catch {
      setDays(previous)
      setError('تعذر تحديث الفترة الآن. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4" aria-busy={busy}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px]">التدقيق والتحليلات</h1>
          <p className="mt-1 text-[16px] text-muted">سجل أعمال الإدارة ومؤشرات المنصة.</p>
        </div>
        <Field label="الفترة">
          <select
            className={inputClass}
            value={days}
            disabled={busy}
            onChange={(event) => {
              const value = Number(event.target.value)
              if (value === 7 || value === 30 || value === 90) void changeRange(value)
            }}
          >
            <option value={7}>آخر 7 أيام</option>
            <option value={30}>آخر 30 يوماً</option>
            <option value={90}>آخر 90 يوماً</option>
          </select>
        </Field>
      </header>

      {analytics ? (
        <>
          <section
            aria-label="ملخص الحسابات والاشتراكات"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <MetricCard
              title="الحسابات المسجلة"
              value={`${analytics.students}`}
              hint={`+${analytics.newStudents} خلال ${days} يوماً`}
            />
            <MetricCard
              title="اشتراكات نشطة"
              value={`${analytics.activeSubscriptions}`}
              hint={`نسبة التحويل: ${analytics.conversionRatePct}%`}
            />
            <MetricCard
              title="أكواد ترويجية مفعّلة"
              value={`${analytics.promoRedemptions}`}
              hint={`خلال ${days} يوماً`}
            />
            <MetricCard
              title="بلاغات مفتوحة"
              value={`${analytics.openReports}`}
              hint="جديدة أو قيد المراجعة"
            />
          </section>

          <Card className="space-y-3">
            <SectionTitle
              title="التقدم نحو هدف الموسم"
              hint={`${analytics.activeSubscriptions} من أصل ${analytics.targetSubscribers} مشترك`}
            />
            <ProgressBar value={analytics.targetProgressPct} label="نسبة التحقيق" />
          </Card>

          <Card>
            <SectionTitle
              title="الإيرادات المعتمدة حسب القناة"
              hint={`طلبات مقبولة خلال آخر ${days} يوماً · معدل إرجاع COD: ${analytics.codReturnRatePct}% (${analytics.codReturned} مرتجع / ${analytics.codDelivered} مسلّم)`}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MetricCard title="CCP" value={`${analytics.revenueByMethod.ccp} دج`} />
              <MetricCard title="BaridiMob" value={`${analytics.revenueByMethod.baridimob} دج`} />
              <MetricCard title="COD" value={`${analytics.revenueByMethod.cod} دج`} />
            </div>
          </Card>

          <Card>
            <SectionTitle
              title="نشاط التعلّم"
              hint={`عدد العمليات خلال آخر ${days} يوماً، وليس عدد الطلاب الفريدين.`}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MetricCard
                title="محاولات التدريب"
                value={`${analytics.activity.practiceAttempts}`}
              />
              <MetricCard title="محاولات الامتحان" value={`${analytics.activity.examAttempts}`} />
              <MetricCard
                title="مراجعات البطاقات"
                value={`${analytics.activity.flashcardReviews}`}
              />
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <SectionTitle title="أكثر الوحدات دراسة" />
              <ul className="space-y-2 text-[15px]">
                {analytics.topUnits.map((unit) => (
                  <li key={unit.unitId} className="flex items-center justify-between gap-2">
                    <span className="truncate">{unit.title}</span>
                    <Badge>{unit.attempts}</Badge>
                  </li>
                ))}
                {analytics.topUnits.length === 0 ? (
                  <li className="text-muted">لا بيانات بعد.</li>
                ) : null}
              </ul>
            </Card>

            <Card>
              <SectionTitle title="أسئلة التدريب الأكثر خطأً" />
              <ul className="space-y-2 text-[15px]">
                {analytics.hardestPractice.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to="/admin/units/$unitId"
                        params={{ unitId: item.unitId }}
                        search={{ entity: 'practice', itemId: item.id }}
                        className="font-mono text-link underline"
                      >
                        <bdi dir="ltr">{item.id}</bdi>
                      </Link>
                      {item.prompt ? (
                        <p className="line-clamp-2 text-[15px] leading-7 text-muted">
                          {item.prompt}
                        </p>
                      ) : null}
                    </div>
                    <Badge tone="danger">
                      {item.errorRatePct}% ({item.wrong}/{item.total})
                    </Badge>
                  </li>
                ))}
                {analytics.hardestPractice.length === 0 ? (
                  <li className="text-muted">لا بيانات بعد.</li>
                ) : null}
              </ul>
            </Card>

            <Card>
              <SectionTitle title="بطاقات تتكرر فيها الصعوبة" />
              <ul className="space-y-2 text-[15px]">
                {analytics.hardestCards.map((card) => (
                  <li key={card.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <bdi dir="ltr" className="font-mono text-muted">
                        {card.id}
                      </bdi>
                      {card.front ? (
                        <p className="line-clamp-2 text-[15px] leading-7 text-muted">
                          {card.front}
                        </p>
                      ) : null}
                    </div>
                    <Badge tone="warning">
                      {card.struggleRatePct}% ({card.struggle}/{card.total})
                    </Badge>
                  </li>
                ))}
                {analytics.hardestCards.length === 0 ? (
                  <li className="text-muted">لا بيانات بعد.</li>
                ) : null}
              </ul>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <SectionTitle title="حالات الطلبات" hint={`طلبات أُنشئت خلال آخر ${days} يوماً.`} />
              <ul className="space-y-2">
                {analytics.orders.map((item) => (
                  <li
                    key={item.status}
                    className="flex min-h-12 items-center justify-between gap-3"
                  >
                    <Badge tone={ORDER_STATUS_TONES[item.status] ?? 'neutral'}>
                      {ORDER_STATUS_LABELS[item.status] ?? item.status}
                    </Badge>
                    <span className="font-heading text-[20px] font-extrabold tabular">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <SectionTitle
                title="حالة الوحدات"
                hint={`المجموع: ${analytics.content.total} وحدة.`}
              />
              <div className="flex flex-wrap gap-2">
                <Badge tone="warning">مسودة: {analytics.content.units.draft}</Badge>
                <Badge tone="success">منشورة: {analytics.content.units.published}</Badge>
                <Badge>مؤرشفة: {analytics.content.units.archived}</Badge>
              </div>
            </Card>
          </div>
        </>
      ) : null}

      <Card>
        <SectionTitle title="سجل الإدارة" hint={`آخر ${days} يوماً، بحد أقصى 150 حدثاً.`} />
        <Field label="تصفية حسب الفاعل أو الإجراء أو الكيان">
          <input
            className={inputClass}
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value)
              setPage(1)
            }}
            placeholder="مثال: content أو اسم المستخدم"
          />
        </Field>
        <ol className="mt-3 divide-y divide-border-soft">
          {visibleLogs.slice((page - 1) * pageSize, page * pageSize).map((log) => (
            <li key={log.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">{actionLabel(log.action)}</Badge>
                <span className="text-[15px] font-semibold">
                  <bdi>{log.actorName ?? log.actorEmail ?? 'حساب إداري'}</bdi>
                </span>
                <time className="text-[15px] text-muted" dateTime={log.created_at}>
                  {formatArabicDateTime(log.created_at)}
                </time>
              </div>
              <p className="text-[15px] leading-7 text-muted">
                {log.entity_table ? <bdi dir="ltr">{log.entity_table}</bdi> : '—'}
                {log.entity_id ? (
                  <>
                    {' · '}معرّف: <bdi dir="ltr">{log.entity_id}</bdi>
                  </>
                ) : null}
              </p>
              {log.metadata !== null &&
              typeof log.metadata === 'object' &&
              Object.keys(log.metadata).length > 0 ? (
                <details>
                  <summary className="min-h-12 cursor-pointer text-[15px] font-semibold text-link">
                    تفاصيل الحدث
                  </summary>
                  <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-control bg-surface-soft p-3 text-[15px] leading-7">
                    {JSON.stringify(log.metadata, null, 2)}
                  </pre>
                </details>
              ) : null}
            </li>
          ))}
          {visibleLogs.length === 0 ? (
            <li className="py-4 text-[15px] text-muted">
              {filter ? 'لا توجد أحداث تطابق التصفية.' : 'لا توجد أحداث إدارية في هذه الفترة.'}
            </li>
          ) : null}
        </ol>
        {visibleLogs.length > pageSize ? (
          <Pagination total={visibleLogs.length} page={page} onChange={setPage} />
        ) : null}
      </Card>
    </div>
  )
}

function MetricCard({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <Card className="space-y-1">
      <p className="text-[15px] text-muted">{title}</p>
      <p className="font-heading text-[26px] font-extrabold text-primary tabular">{value}</p>
      {hint ? <p className="text-[15px] text-muted">{hint}</p> : null}
    </Card>
  )
}
