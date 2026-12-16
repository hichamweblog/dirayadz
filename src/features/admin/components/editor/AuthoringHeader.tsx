import { Link } from '@tanstack/react-router'
import { Badge, Button } from '#/components/ui/primitives'
import { STATUS_LABELS, STATUS_TONES } from '#/features/admin/logic/wysiwyg'
import type { StudioMode } from '../../hooks/useAuthoringStudio'

export function AuthoringHeader({
  unitTitle,
  status,
  mode,
  counts,
  onModeChange,
  draftsCount,
  revisionsCount,
  showRevisions,
  showMeta,
  onToggleRevisions,
  onToggleMeta,
}: {
  unitTitle: string
  status: string
  mode: StudioMode
  counts: {
    sections: number
    memorize: number
    practice: number
    exam: number
    nodes: number
  }
  onModeChange: (next: StudioMode) => void
  draftsCount: number
  revisionsCount: number
  showRevisions: boolean
  showMeta: boolean
  onToggleRevisions: () => void
  onToggleMeta: () => void
}) {
  const tabs: Array<{ id: StudioMode; label: string }> = [
    { id: 'understand', label: `1. افهم (${counts.sections})` },
    { id: 'memorize', label: `2. احفظ (${counts.memorize})` },
    { id: 'practice', label: `3. تدرب (${counts.practice})` },
    { id: 'exam', label: `4. أجب بمنهجية (${counts.exam})` },
    { id: 'reference', label: `المرجع (${counts.nodes})` },
    { id: 'preview', label: 'معاينة الطالب الحية' },
  ]

  return (
    <header className="space-y-3 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link to="/admin/units" className="text-[15px] font-bold text-link underline">
            ← العودة إلى فهرس الوحدات
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-extrabold text-text">{unitTitle}</h1>
            <Badge tone={STATUS_TONES[status] ?? 'neutral'}>
              {STATUS_LABELS[status] ?? status}
            </Badge>
            {draftsCount > 0 ? (
              <Badge tone="warning">{draftsCount} تعديلات قيد التحرير</Badge>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button tone="ghost" onClick={onToggleMeta}>
            {showMeta ? 'إخفاء إعدادات الوحدة' : 'إعدادات الوحدة والنشر'}
          </Button>
          <Button tone="ghost" onClick={onToggleRevisions}>
            {showRevisions ? 'إخفاء السجل' : `سجل النسخ (${revisionsCount})`}
          </Button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="أركان القالب التعليمي الأربعة في المحرر"
        className="flex flex-wrap gap-2 border-t-2 border-border-soft pt-3"
      >
        {tabs.map((item) => {
          const selected = mode === item.id
          const isPreview = item.id === 'preview'
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onModeChange(item.id)}
              className={`min-h-12 rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
                selected
                  ? isPreview
                    ? 'border-text bg-accent-yellow text-text shadow-hard-sm'
                    : 'border-text bg-primary text-on-primary shadow-hard-sm'
                  : 'border-border bg-surface text-text hover:border-text hover:bg-surface-soft'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </header>
  )
}
