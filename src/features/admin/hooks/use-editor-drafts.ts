import { useBlocker } from '@tanstack/react-router'
import { createContext, useContext, useRef, useState } from 'react'
import type { FormState } from '../components/cms/form-state'

// This map only lives while this authorized unit editor is mounted. Answer
// keys and unpublished material must never go into browser storage.
export function useEditorDrafts(resolveUpdatedAt?: (key: string) => string | null) {
  const [drafts, setDrafts] = useState(() => new Map<string, FormState>())
  const baselinesRef = useRef(new Map<string, string | null>())
  const dirty = drafts.size > 0
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('لديك تعديلات لم تُحفظ. هل تريد مغادرة المحرّر وفقدانها؟'),
    enableBeforeUnload: dirty,
  })
  function write(key: string, values?: FormState) {
    if (values) {
      if (!baselinesRef.current.has(key)) {
        baselinesRef.current.set(key, resolveUpdatedAt ? resolveUpdatedAt(key) : null)
      }
    } else {
      baselinesRef.current.delete(key)
    }
    setDrafts((prev) => {
      const next = new Map(prev)
      if (values) next.set(key, values)
      else next.delete(key)
      return next
    })
  }
  function expectedUpdatedAt(key: string): string | null {
    if (baselinesRef.current.has(key)) return baselinesRef.current.get(key) ?? null
    return resolveUpdatedAt ? resolveUpdatedAt(key) : null
  }
  return { drafts, write, expectedUpdatedAt }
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
