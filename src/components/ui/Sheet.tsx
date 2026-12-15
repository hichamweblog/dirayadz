import { type ReactNode, useEffect, useId, useRef } from 'react'
import { Button } from './primitives'

export function Sheet({
  title,
  children,
  onDismiss,
}: {
  title: string
  children: ReactNode
  onDismiss: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={onDismiss}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[85dvh] w-full max-w-lg overscroll-contain rounded-t-card border-2 border-text bg-surface px-5 pb-6 text-text shadow-hard-lg backdrop:bg-text/60 sm:inset-y-0 sm:my-auto sm:rounded-card"
    >
      <header className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-3 border-b-2 border-text bg-surface py-2">
        <h2 id={id} className="text-xl">
          {title}
        </h2>
        <Button tone="ghost" onClick={onDismiss}>
          إغلاق
        </Button>
      </header>
      {children}
    </dialog>
  )
}
