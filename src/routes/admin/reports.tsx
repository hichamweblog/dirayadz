import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { reportTabToCmsEntity } from '#/features/admin/logic/cms'
import { listReportsFn, updateReportStatusFn } from '#/features/admin/server/settings.fns'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/admin/reports')({
  loader: () => listReportsFn(),
  component: AdminReportsPage,
})

const KIND_LABELS: Record<string, string> = {
  scientific: 'علمية',
  quran_hadith: 'آية/حديث',
  linguistic: 'لغوية',
  question_answer: 'سؤال/إجابة',
  technical: 'تقنية',
  suggestion: 'اقتراح',
}

const STATUS_TONES: Record<string, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  new: 'warning',
  reviewing: 'info',
  fixed: 'success',
  rejected: 'neutral',
}

const STATUS_LABELS: Record<string, string> = {
  new: 'جديد',
  reviewing: 'قيد المراجعة',
  fixed: 'تم الإصلاح',
  rejected: 'مرفوض',
}

function AdminReportsPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function update(reportId: string, status: 'new' | 'reviewing' | 'fixed' | 'rejected') {
    setError(null)
    const response = await updateReportStatusFn({
      data: { reportId, status, adminNote: note.trim() || undefined },
    })
    if (!response.ok) {
      setError(response.message)
      return
    }
    setNote('')
    await router.invalidate()
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Card>
        <SectionTitle title="بلاغات المحتوى" hint="بلاغات الطلاب على النصوص والبطاقات والأسئلة." />
        <textarea
          className={`${inputClass} mb-3 min-h-16`}
          placeholder="ملاحظة إدارية تُرفق مع تغيير الحالة (اختياري)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <ul className="divide-y divide-border-soft">
          {result.data.reports.map((report) => (
            <li key={report.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONES[report.status] ?? 'neutral'}>
                  {STATUS_LABELS[report.status] ?? report.status}
                </Badge>
                <Badge>{KIND_LABELS[report.kind] ?? report.kind}</Badge>
                <span className="text-[15px] text-muted">
                  <bdi>{report.email ?? '—'}</bdi> ·{' '}
                  {report.unit_id ? <bdi dir="ltr">{report.unit_id}</bdi> : 'عام'} ·{' '}
                  {report.tab ?? '—'}
                  {report.item_id ? (
                    <>
                      {' '}
                      · <bdi dir="ltr">{report.item_id}</bdi>
                    </>
                  ) : null}
                </span>
                <span className="text-[15px] text-muted">
                  {formatArabicDate(report.created_at)}
                </span>
              </div>
              <p className="text-[15px] leading-8">{report.message}</p>
              {report.admin_note ? (
                <p className="text-[15px] text-muted">ملاحظة: {report.admin_note}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {report.unit_id ? (
                  <Link
                    to="/admin/units/$unitId"
                    params={{ unitId: report.unit_id }}
                    search={{
                      entity: reportTabToCmsEntity(report.tab),
                      itemId: report.item_id ?? undefined,
                    }}
                    className="inline-flex min-h-12 items-center rounded-control border-2 border-text bg-surface px-3 text-[15px] font-semibold text-text shadow-hard-sm transition hover:bg-accent-yellow"
                  >
                    فتح في المحرر
                  </Link>
                ) : null}
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() => void update(report.id, 'reviewing')}
                >
                  قيد المراجعة
                </Button>
                <Button size="sm" onClick={() => void update(report.id, 'fixed')}>
                  تم الإصلاح
                </Button>
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() => void update(report.id, 'rejected')}
                >
                  رفض
                </Button>
              </div>
            </li>
          ))}
          {result.data.reports.length === 0 ? (
            <li className="py-3 text-[15px] text-muted">لا توجد بلاغات.</li>
          ) : null}
        </ul>
      </Card>
    </div>
  )
}
