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
  const [students, setStudents] = useState(() => (result.ok ? result.data.students : []))
  const [total, setTotal] = useState(() => (result.ok ? result.data.total : 0))
  const [selectedDetails, setSelectedDetails] = useState<StudentDetailsPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function search(event?: React.FormEvent) {
    event?.preventDefault()
    setBusy(true)
    setError(null)
    const response = await listStudentsFn({ data: { query: query.trim() || undefined } })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    setStudents(response.data.students)
    setTotal(response.data.total)
  }

  async function inspectStudent(userId: string) {
    setBusy(true)
    setError(null)
    const response = await getStudentDetailsFn({ data: { userId } })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    setSelectedDetails(response.data)
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card className="space-y-3">
        <SectionTitle title="الطلاب" hint={`${total} حساب مطابق.`} />
        <search>
          <form onSubmit={(event) => void search(event)} className="flex flex-wrap items-end gap-2">
            <Field label="بحث بالبريد">
              <input
                type="search"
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
            <Button type="submit" disabled={busy}>
              {busy ? 'جارٍ البحث…' : 'بحث'}
            </Button>
          </form>
        </search>

        <ul className="divide-y divide-border">
          {students.map((student) => (
            <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-[16px] font-semibold" dir="ltr">
                  {student.email}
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
      </Card>

      {selectedDetails ? (
        <StudentDetailCard
          details={selectedDetails}
          onReload={async () => {
            await inspectStudent(selectedDetails.profile.id)
            await search()
          }}
        />
      ) : null}
    </div>
  )
}
