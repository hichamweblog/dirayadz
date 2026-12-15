import type { RefObject } from 'react'
import { applyBookSnippet, type BookSnippetKind } from '#/features/admin/logic/wysiwyg'

const TOOLBAR_ACTIONS: { kind: BookSnippetKind; label: string }[] = [
  { kind: 'heading', label: 'عنوان رئيسي' },
  { kind: 'subheading', label: 'عنوان فرعي' },
  { kind: 'bullet', label: '● نقطة' },
  { kind: 'subbullet', label: '▪ فرعية' },
  { kind: 'understand', label: 'كيف يفهمها الطالب؟' },
  { kind: 'warning', label: 'قاعدة ذهبية' },
  { kind: 'benefit', label: 'فائدة' },
  { kind: 'quran', label: '﴿آية﴾' },
  { kind: 'hadith', label: '«حديث»' },
]

export function BookFormatToolbar({
  textareaRef,
  value,
  onChange,
  showPreview,
  onTogglePreview,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (next: string) => void
  showPreview: boolean
  onTogglePreview: () => void
}) {
  function insert(kind: BookSnippetKind) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const { nextText, caretPos } = applyBookSnippet(value, kind, start, end)
    onChange(nextText)
    requestAnimationFrame(() => {
      if (!textareaRef.current) return
      textareaRef.current.focus()
      textareaRef.current.setSelectionRange(caretPos, caretPos)
    })
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border-2 border-border bg-surface-soft px-2.5 py-2">
      <div className="flex flex-wrap gap-1.5">
        {TOOLBAR_ACTIONS.map((item) => (
          <button
            key={item.kind}
            type="button"
            onClick={() => insert(item.kind)}
            className="min-h-12 rounded-control border-2 border-border bg-surface px-3 text-base font-semibold text-text transition hover:bg-surface-soft"
          >
            {item.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onTogglePreview}
        aria-pressed={showPreview}
        className={`min-h-9 rounded-control border-2 px-3 text-[14px] font-bold ${
          showPreview
            ? 'border-primary bg-primary text-on-primary'
            : 'border-border bg-surface text-secondary'
        }`}
      >
        {showPreview ? 'إخفاء المعاينة الحية' : 'عرض المعاينة الحية'}
      </button>
    </div>
  )
}
