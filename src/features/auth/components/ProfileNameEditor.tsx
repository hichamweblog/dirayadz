import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Alert, Button, inputClass } from '#/components/ui/primitives'
import { updateProfileNameFn } from '../server/auth.fns'

export function ProfileNameEditor({ initialName }: { initialName: string | null }) {
  const [name, setName] = useState(initialName ?? '')
  const [draftName, setDraftName] = useState(initialName ?? '')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fullName = draftName.trim()
    if (fullName.length < 2) {
      setError('اكتب اسماً لا يقل عن حرفين.')
      return
    }

    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await updateProfileNameFn({ data: { fullName } })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setName(fullName)
      setDraftName(fullName)
      setEditing(false)
      setNotice('تم تحديث الاسم.')
    } catch {
      setError('تعذّر تحديث الاسم الآن. تحقق من اتصالك وحاول مجدداً.')
    } finally {
      setSaving(false)
    }
  }

  function cancelEdit() {
    setDraftName(name)
    setError(null)
    setEditing(false)
  }

  return (
    <div className="space-y-3">
      {editing ? (
        <form onSubmit={(event) => void saveName(event)} className="space-y-3">
          <label htmlFor="account-full-name" className="block text-base font-semibold text-text">
            الاسم الظاهر
          </label>
          <input
            ref={inputRef}
            id="account-full-name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={draftName}
            disabled={saving}
            onChange={(event) => setDraftName(event.target.value)}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ الاسم'}
            </Button>
            <Button type="button" tone="ghost" disabled={saving} onClick={cancelEdit}>
              إلغاء
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[19px] font-semibold">{name || 'طالب دِراية'}</p>
          <Button
            size="sm"
            tone="secondary"
            onClick={() => {
              setDraftName(name)
              setError(null)
              setNotice(null)
              setEditing(true)
            }}
          >
            تعديل الاسم
          </Button>
        </div>
      )}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
    </div>
  )
}
