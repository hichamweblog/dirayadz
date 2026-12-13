import { createFileRoute, useRouter } from '@tanstack/react-router'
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
import { listStudentsFn } from '#/features/admin/server/settings.fns'
import { formatArabicDate } from '#/lib/dates'

export const Route = createFileRoute('/admin/students')({
  loader: () => listStudentsFn({ data: {} }),
  component: AdminStudentsPage,
})

function AdminStudentsPage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!result.ok) return <Alert tone="danger">{result.message}</Alert>

  async function search() {
    setBusy(true)
    setError(null)
    const response = await listStudentsFn({ data: { query: query.trim() || undefined } })
    setBusy(false)
    if (!response.ok) {
      setError(response.message)
      return
    }
    await router.invalidate()
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Card className="space-y-3">
        <SectionTitle title="الطلاب" hint={`${result.data.total} حساب مسجل.`} />
        <div className="flex flex-wrap items-end gap-2">
          <Field label="بحث بالبريد">
            <input
              className={inputClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="student@example.com"
              dir="ltr"
            />
          </Field>
          <Button onClick={() => void search()} disabled={busy}>
            {busy ? 'جارٍ البحث…' : 'بحث'}
          </Button>
        </div>
        <ul className="divide-y divide-border">
          {result.data.students.map((student) => (
            <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-[16px] font-semibold" dir="ltr">
                  {student.email}
                </p>
                <p className="text-[15px] text-muted">
                  {student.full_name ?? '—'} · {formatArabicDate(student.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {student.is_suspended ? <Badge tone="danger">موقوف</Badge> : null}
                {student.subscription ? (
                  <Badge tone="success">
                    اشتراك حتى {formatArabicDate(student.subscription.ends_at)}
                  </Badge>
                ) : (
                  <Badge>بدون اشتراك</Badge>
                )}
              </div>
            </li>
          ))}
          {result.data.students.length === 0 ? (
            <li className="py-3 text-[15px] text-muted">لا نتائج.</li>
          ) : null}
        </ul>
      </Card>
    </div>
  )
}
