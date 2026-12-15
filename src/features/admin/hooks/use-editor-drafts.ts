import { useBlocker } from '@tanstack/react-router'
import { createContext, useContext, useState } from 'react'
import type { FormState } from '../components/cms/form-state'

// This map only lives while this authorized unit editor is mounted. Answer
// keys and unpublished material must never go into browser storage.
export function useEditorDrafts() {
  const [drafts, setDrafts] = useState(() => new Map<string, FormState>())
  const dirty = drafts.size > 0
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('لديك تعديلات لم تُحفظ. هل تريد مغادرة المحرّر وفقدانها؟'),
    enableBeforeUnload: dirty,
  })
  function write(key: string, values?: FormState) {
    setDrafts((prev) => {
      const next = new Map(prev)
      if (values) next.set(key, values)
      else next.delete(key)
      return next
    })
  }
  return { drafts, write }
}
export const DraftContext = createContext<ReturnType<typeof useEditorDrafts> | null>(null)

export function useEditorialForm(
  entity: string,
  id: string | null,
  initial: FormState,
  onCancel: () => void,
) {
  const store = useContext(DraftContext)
  if (!store) throw new Error('Missing unit editor')
  const key = `${entity}:${id ?? 'new'}`
  const changed = store.drafts.get(key)
  function cancel() {
    if (changed && !window.confirm('تجاهل تعديلات هذا العنصر؟')) return
    store?.write(key)
    onCancel()
  }
  return {
    values: changed ?? initial,
    setValues: (value: FormState) => store.write(key, value),
    cancel,
  }
}
