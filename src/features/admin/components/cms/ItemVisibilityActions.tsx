import { EyeIcon, EyeOffIcon, TrashIcon } from '#/components/layout/icons'
import type { CmsEntity } from '#/features/admin/logic/cms'

export type VisibilityScope = 'default' | 'lesson' | 'memorize'

export type VisibilityToggleFn = (
  entity: CmsEntity,
  id: string,
  visible: boolean,
  scope?: VisibilityScope,
) => Promise<boolean>

export type DeleteEntityFn = (
  entity: CmsEntity,
  id: string,
  confirmMessage?: string,
) => Promise<boolean>

export function ItemVisibilityActions({
  hidden,
  busy,
  hideLabel = 'إخفاء عن الطالب',
  showLabel = 'إظهار للطالب',
  editLabel,
  deleteLabel = 'حذف',
  onToggleVisibility,
  onEdit,
  onDelete,
}: {
  hidden: boolean
  busy?: boolean
  hideLabel?: string
  showLabel?: string
  editLabel?: string
  deleteLabel?: string
  onToggleVisibility?: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {onToggleVisibility ? (
        <button
          type="button"
          disabled={busy}
          aria-pressed={hidden}
          title={hidden ? showLabel : hideLabel}
          onClick={onToggleVisibility}
          className={`inline-flex min-h-12 items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-[14px] font-bold transition disabled:opacity-50 ${
            hidden
              ? 'border-success bg-success-soft text-success hover:bg-success/15'
              : 'border-border bg-accent-yellow/35 text-text hover:bg-accent-yellow/60'
          }`}
        >
          {hidden ? (
            <EyeIcon className="h-4 w-4 shrink-0" />
          ) : (
            <EyeOffIcon className="h-4 w-4 shrink-0" />
          )}
          <span>{hidden ? showLabel : hideLabel}</span>
        </button>
      ) : null}

      {onEdit && editLabel ? (
        <button
          type="button"
          disabled={busy}
          onClick={onEdit}
          className="inline-flex min-h-12 items-center rounded-control border-2 border-border bg-surface px-3 py-1.5 text-[14px] font-bold text-primary transition hover:bg-surface-soft disabled:opacity-50"
        >
          {editLabel}
        </button>
      ) : null}

      {onDelete ? (
        <button
          type="button"
          disabled={busy}
          aria-label={deleteLabel}
          title={deleteLabel}
          onClick={onDelete}
          className="inline-flex min-h-12 items-center gap-1.5 rounded-control border-2 border-danger bg-danger-soft px-3 py-1.5 text-[14px] font-bold text-danger transition hover:bg-danger/15 disabled:opacity-50"
        >
          <TrashIcon className="h-4 w-4 shrink-0" />
          <span>{deleteLabel}</span>
        </button>
      ) : null}
    </div>
  )
}
