import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  inputClass,
  SectionTitle,
} from '#/components/ui/primitives'
import { Sheet } from '#/components/ui/Sheet'
import { Pagination } from '#/features/admin/components/Pagination'
import {
  StudentDetailCard,
  type StudentDetailsPayload,
} from '#/features/admin/components/StudentDetailCard'
import { listStudentsFn } from '#/features/admin/server/settings.fns'
import { getStudentDetailsFn } from '#/features/admin/server/students.fns'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/admin/students')({
  loader: () => listStudentsFn({ data: {} }),
  component: AdminStudentsPage,
})

function AdminStudentsPage() {
  const result = Route.useLoaderData()
  const [query, setQuery] = useState('')
  const [account, setAccount] = useState<'active' | 'suspended' | ''>('')
  const [applied, setApplied] = useState({ query, account })
  const [page, setPage] = useState(1)
  const [students, setStudents] = useState(() => (result.ok ? result.data.students : []))
  const [total, setTotal] = useState(() => (result.ok ? result.data.total : 0))
  const [selectedDetails, setSelectedDetails] = useState<StudentDetailsPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function search(next: number, filters = applied) {
    setBusy(true)
    setError(null)
    try {
      const response = await listStudentsFn({
        data: {
          page: next,
          account: filters.account || undefined,
          query: filters.query.trim() || undefined,
        },
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setStudents(response.data.students)
      setTotal(response.data.total)
      setPage(next)
      setApplied(filters)
    } catch {
      setError('تعذّر تحديث القائمة. أعد المحاولة.')
    } finally {
      setBusy(false)
    }
  }

  async function inspectStudent(userId: string) {
    setBusy(true)
    setError(null)
    try {
      const response = await getStudentDetailsFn({ data: { userId } })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setSelectedDetails(response.data)
    } catch {
      setError('تعذّر تحميل تفاصيل الطالب.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-chapter">الطلاب</h1>
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card className="space-y-3">
        <SectionTitle title="دليل الحسابات" hint={`${total} حساب مطابق.`} />
        <search>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void search(1, { query, account })
            }}
            className="flex flex-wrap items-end gap-2"
          >
            <Field label="بحث بالبريد">
              <input
                type="search"
                maxLength={120}
                className={inputClass}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="student@example.com"
                dir="ltr"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </Field>
            <Field label="حالة الحساب">
              <select
                className={inputClass}
                value={account}
                onChange={(e) =>
                  setAccount(
                    e.target.value === 'active'
                      ? 'active'
                      : e.target.value === 'suspended'
                        ? 'suspended'
                        : '',
                  )
                }
              >
                <option value="">كل الحسابات</option>
                <option value="active">نشط</option>
                <option value="suspended">موقوف</option>
              </select>
            </Field>
            <Button type="submit" disabled={busy}>
              {busy ? 'جارٍ البحث…' : 'بحث'}
            </Button>
          </form>
        </search>

        <ul className="divide-y divide-border-soft">
          {students.map((student) => (
            <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-[16px] font-semibold" dir="ltr">
                  <bdi className="break-all">{student.email}</bdi>
                </p>
                <p className="text-[15px] text-muted">
                  {student.full_name ?? '—'} · {formatArabicDate(student.created_at)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {student.is_suspended ? <Badge tone="danger">موقوف</Badge> : null}
                {student.subscription ? (
                  <Badge tone="success">
                    اشتراك حتى {formatArabicDate(student.subscription.ends_at)}
                  </Badge>
                ) : (
                  <Badge>بدون اشتراك</Badge>
                )}
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={busy}
                  onClick={() => void inspectStudent(student.id)}
                >
                  التفاصيل والأجهزة
                </Button>
              </div>
            </li>
          ))}
          {students.length === 0 ? (
            <li className="py-3 text-[15px] text-muted">لا نتائج.</li>
          ) : null}
        </ul>
        <Pagination total={total} page={page} onChange={(p) => void search(p)} disabled={busy} />
      </Card>

      {selectedDetails ? (
        <Sheet title="ملف الطالب" onDismiss={() => setSelectedDetails(null)}>
          <StudentDetailCard
            details={selectedDetails}
            onReload={async () => {
              await inspectStudent(selectedDetails.profile.id)
              await search(page)
            }}
          />
        </Sheet>
      ) : null}
    </div>
  )
}
