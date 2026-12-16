import { useEffect, useRef, useState } from 'react'
import { CheckIcon } from '#/components/layout/icons'
import { Alert, Badge, Button, Card, EmptyState, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  STATUS_LABELS,
  STATUS_TONES,
  sortCmsRows,
  toReligiousTexts,
} from '#/features/admin/logic/wysiwyg'
import {
  InlineFormattedText,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import {
  ALL_SELECTION_MODES,
  formatInteractiveModelSummary,
  isInteractiveMode,
  type PracticeSelectionMode,
  parseAnswerSpec,
  parseInteractionData,
  SELECTION_MODE_LABELS,
} from '#/features/learning/logic/interactive-practice'
import { DuplicateQuestion } from './DuplicateQuestion'
import { blank, type CmsRow, type FormState, fromRow } from './form-state'
import { ItemVisibilityActions, type VisibilityToggleFn } from './ItemVisibilityActions'
import { PracticeInlineEditor } from './PracticeInlineEditor'

const KIND_LABELS: Record<string, string> = {
  practice: 'تدريب',
  comprehension: 'فهم واستنتاج',
  drill: 'تمرين سريع',
}

export function PracticeWysiwygTab({
  practice,
  choices,
  answerKeys,
  texts,
  busy,
  focusItemId,
  onSave,
  onToggleVisibility,
  onDelete,
}: {
  practice: CmsRow[]
  choices: CmsRow[]
  answerKeys: CmsRow[]
  texts: CmsRow[]
  busy: boolean
  focusItemId: string | null
  onSave: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
  onToggleVisibility?: VisibilityToggleFn
  onDelete: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const sorted = sortCmsRows(practice)
  const textViews = toReligiousTexts(texts)
  const [kindFilter, setKindFilter] = useState<'all' | 'practice' | 'comprehension' | 'drill'>(
    'all',
  )
  const [modeFilter, setModeFilter] = useState<
    'all' | PracticeSelectionMode | 'missing_explanation'
  >('all')
  const [index, setIndex] = useState(0)
  const [editing, setEditing] = useState<string | null | undefined>(undefined)
  const appliedFocusRef = useRef<string | null>(null)
  const keyByPracticeId = new Map(answerKeys.map((k) => [String(k.practice_id), k]))

  useEffect(() => {
    if (!focusItemId) {
      appliedFocusRef.current = null
      return
    }
    if (appliedFocusRef.current === focusItemId) return
    const idx = sorted.findIndex((item) => String(item.id) === focusItemId)
    if (idx >= 0) {
      appliedFocusRef.current = focusItemId
      setKindFilter('all')
      setModeFilter('all')
      setIndex(idx)
      setEditing(focusItemId)
    }
  }, [focusItemId, sorted])

  const filtered = sorted.filter((item) => {
    if (kindFilter !== 'all' && String(item.kind) !== kindFilter) return false
    if (modeFilter === 'missing_explanation') {
      const k = keyByPracticeId.get(String(item.id))
      return typeof k?.explanation !== 'string' || !k.explanation.trim()
    }
    if (modeFilter !== 'all' && String(item.selection_mode ?? 'single') !== modeFilter) return false
    return true
  })
  const safeIndex = Math.min(index, Math.max(filtered.length - 1, 0))
  const current = filtered[safeIndex]

  if (sorted.length === 0 && editing === undefined) {
    return (
      <div className="mx-auto max-w-[780px] space-y-4">
        <EmptyState
          title="لا توجد تدريبات في هذه الوحدة"
          description="أضف أول سؤال تدريب تفاعلي يظهر للطالب مباشرة بعد الدرس."
          action={<Button onClick={() => setEditing(null)}>+ سؤال تدريب جديد</Button>}
        />
      </div>
    )
  }

  const rowChoices = current
    ? sortCmsRows(choices.filter((c) => String(c.practice_id) === String(current.id)))
    : []
  const rowKey = current ? keyByPracticeId.get(String(current.id)) : undefined
  const correctIds = Array.isArray(rowKey?.correct_choice_ids)
    ? (rowKey.correct_choice_ids as string[])
    : []
  const sourceText =
    current && typeof current.text_id === 'string'
      ? (textViews.find((t) => t.id === current.text_id) ?? null)
      : null

  return (
    <div className="mx-auto max-w-[780px] space-y-5">
      <SectionTitle
        title="3. تدرب — الأسئلة التفاعلية والتثبيت السريع"
        hint="أسئلة لمسية فورية التصحيح مع تعليل يظهر بعد كل إجابة (صواب/خطأ، بنك كلمات، تصنيف، مطابقة، اختيار)."
        action={
          <div className="flex flex-wrap gap-2">
            {current && editing === undefined && (
              <DuplicateQuestion
                entity="practice"
                position={sorted.length}
                values={fromRow('practice', current, rowChoices, rowKey, [], [])}
                onOpen={() => setEditing(null)}
              />
            )}
            <Button size="sm" tone="secondary" onClick={() => setEditing(null)}>
              + سؤال تدريب جديد
            </Button>
          </div>
        }
      />

      {sorted.length > 0 ? (
        <div className="space-y-2">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">تصفية نوع أسئلة التدريب</legend>
            {(['all', 'practice', 'comprehension', 'drill'] as const).map((kind) => {
              const count =
                kind === 'all'
                  ? sorted.length
                  : sorted.filter((q) => String(q.kind) === kind).length
              if (kind !== 'all' && count === 0) return null
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setKindFilter(kind)
                    setIndex(0)
                    setEditing(undefined)
                  }}
                  className={`min-h-10 rounded-control border-2 px-3 text-[14px] font-semibold ${
                    kindFilter === kind
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-border bg-surface text-text'
                  }`}
                >
                  {kind === 'all' ? 'الكل' : (KIND_LABELS[kind] ?? kind)} ({count})
                </button>
              )
            })}
          </fieldset>

          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">تصفية نمط الإجابة التفاعلية</legend>
            <button
              type="button"
              onClick={() => {
                setModeFilter('all')
                setIndex(0)
                setEditing(undefined)
              }}
              className={`min-h-10 rounded-control border-2 px-3 text-[13px] font-semibold ${
                modeFilter === 'all'
                  ? 'border-secondary bg-secondary text-on-primary'
                  : 'border-border bg-surface text-text'
              }`}
            >
              كل الأنماط
            </button>
            {ALL_SELECTION_MODES.map((mode) => {
              const count = sorted.filter(
                (q) => String(q.selection_mode ?? 'single') === mode,
              ).length
              if (count === 0) return null
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setModeFilter(mode)
                    setIndex(0)
                    setEditing(undefined)
                  }}
                  className={`min-h-10 rounded-control border-2 px-3 text-[13px] font-semibold ${
                    modeFilter === mode
                      ? 'border-secondary bg-secondary text-on-primary'
                      : 'border-border bg-surface text-text'
                  }`}
                >
                  {SELECTION_MODE_LABELS[mode]} ({count})
                </button>
              )
            })}
            {(() => {
              const missingExpCount = sorted.filter((q) => {
                const k = keyByPracticeId.get(String(q.id))
                return typeof k?.explanation !== 'string' || !k.explanation.trim()
              }).length
              if (missingExpCount === 0) return null
              return (
                <button
                  type="button"
                  onClick={() => {
                    setModeFilter('missing_explanation')
                    setIndex(0)
                    setEditing(undefined)
                  }}
                  className={`min-h-10 rounded-control border-2 px-3 text-[13px] font-semibold ${
                    modeFilter === 'missing_explanation'
                      ? 'border-warning bg-warning-soft text-text'
                      : 'border-border bg-surface text-warning'
                  }`}
                >
                  بدون تعليل ({missingExpCount})
                </button>
              )
            })()}
          </fieldset>
        </div>
      ) : null}

      {filtered.length > 1 ? (
        <nav aria-label="أرقام أسئلة التدريب" className="flex flex-wrap gap-1.5">
          {filtered.map((item, idx) => (
            <button
              key={String(item.id)}
              type="button"
              onClick={() => {
                setIndex(idx)
                setEditing(undefined)
              }}
              className={`inline-flex h-10 min-w-10 items-center justify-center rounded-control border-2 px-2.5 text-[14px] font-bold tabular ${
                idx === safeIndex
                  ? 'border-primary bg-primary text-on-primary'
                  : item.status === 'archived'
                    ? 'border-dashed border-muted bg-surface-tint text-muted hover:bg-surface-soft'
                    : 'border-border bg-surface text-text hover:bg-surface-soft'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </nav>
      ) : null}

      {editing !== undefined ? (
        <Card className="border-2 border-primary">
          <PracticeInlineEditor
            key={editing ?? 'new-practice'}
            editingId={editing}
            initialValues={
              editing && current
                ? fromRow('practice', current, rowChoices, rowKey, [], [])
                : blank('practice', null, sorted.length)
            }
            texts={textViews}
            busy={busy}
            onSave={async (vals) => {
              const savedId = await onSave('practice', editing, vals)
              if (savedId) setEditing(undefined)
            }}
            onToggleVisibility={
              editing && onToggleVisibility
                ? async () => {
                    const rawItem = sorted.find((p) => String(p.id) === editing)
                    await onToggleVisibility('practice', editing, rawItem?.status === 'archived')
                  }
                : undefined
            }
            onDelete={
              editing
                ? async () => {
                    if (await onDelete('practice', editing)) setEditing(undefined)
                  }
                : undefined
            }
            onCancel={() => setEditing(undefined)}
          />
        </Card>
      ) : current ? (
        <Card
          className={`space-y-4 border-2 ${
            current.status === 'archived'
              ? 'border-dashed border-muted bg-surface-tint/70 opacity-85'
              : 'border-primary/15'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">{KIND_LABELS[String(current.kind)] ?? String(current.kind)}</Badge>
              <Badge tone="neutral">
                {SELECTION_MODE_LABELS[
                  String(current.selection_mode ?? 'single') as PracticeSelectionMode
                ] ?? String(current.selection_mode)}
              </Badge>
              {current.skill ? <Badge>{String(current.skill)}</Badge> : null}
              <Badge tone={STATUS_TONES[String(current.status)] ?? 'neutral'}>
                {current.status === 'archived'
                  ? 'مخفي عن الطالب'
                  : (STATUS_LABELS[String(current.status)] ?? String(current.status))}
              </Badge>
              {!rowKey?.explanation || !String(rowKey.explanation).trim() ? (
                <Badge tone="warning">بدون تعليل فوري</Badge>
              ) : null}
              {!current.primary_node_id ? <Badge tone="warning">غير مربوط بمفهوم</Badge> : null}
            </div>
            <ItemVisibilityActions
              hidden={current.status === 'archived'}
              busy={busy}
              hideLabel="إخفاء السؤال"
              showLabel="إظهار السؤال"
              editLabel="تعديل السؤال مباشرة"
              deleteLabel="حذف السؤال"
              onToggleVisibility={
                onToggleVisibility
                  ? () =>
                      void onToggleVisibility(
                        'practice',
                        String(current.id),
                        current.status === 'archived',
                      )
                  : undefined
              }
              onEdit={() => setEditing(String(current.id))}
              onDelete={() => void onDelete('practice', String(current.id))}
            />
          </div>

          {sourceText && !String(current.prompt ?? '').includes(sourceText.body.slice(0, 24)) ? (
            <ScripturalSourceCard source={sourceText} />
          ) : null}

          <p className="lesson-prose text-[19px]">
            <InlineFormattedText text={String(current.prompt ?? '')} />
          </p>

          {current.selection_mode === 'open' || current.selection_mode === 'fill_blank' ? (
            <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-3.5">
              <p className="text-[14px] font-bold text-secondary">
                {current.selection_mode === 'fill_blank'
                  ? 'الإجابات المقبولة لإكمال الفراغ (تصحيح آلي)'
                  : 'الإجابة النموذجية (سرية قبل تسليم الطالب)'}
              </p>
              <p className="whitespace-pre-line text-[16px] leading-8">
                <InlineFormattedText text={String(rowKey?.model_answer ?? '—')} />
              </p>
            </div>
          ) : isInteractiveMode(String(current.selection_mode)) ? (
            <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-3.5">
              <p className="text-[14px] font-bold text-secondary">
                {SELECTION_MODE_LABELS[String(current.selection_mode) as PracticeSelectionMode]}
              </p>
              <ul className="space-y-1 text-[16px] leading-7 text-text">
                {formatInteractiveModelSummary(
                  parseInteractionData(current.interaction_data),
                  parseAnswerSpec(rowKey?.answer_spec),
                ).map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="space-y-2">
              {rowChoices.map((choice) => {
                const choiceId = String(choice.choice_id ?? '')
                const isCorrect = correctIds.includes(choiceId)
                return (
                  <li
                    key={choiceId}
                    className={`flex min-h-12 items-center gap-2.5 rounded-control border-2 px-3.5 py-2 text-[17px] ${
                      isCorrect
                        ? 'border-success bg-success-soft/75 font-semibold text-success'
                        : 'border-border bg-surface text-text'
                    }`}
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-current text-[14px] font-bold">
                      {isCorrect ? <CheckIcon className="h-4 w-4" /> : choiceId}
                    </span>
                    <span className="flex-1">{String(choice.body ?? '')}</span>
                  </li>
                )
              })}
            </ul>
          )}

          {rowKey?.explanation ? (
            <Alert tone="info" title="التفسير والتوجيه المنهجي">
              <InlineFormattedText text={String(rowKey.explanation)} />
            </Alert>
          ) : null}

          {filtered.length > 1 ? (
            <div className="flex justify-between border-t border-border-soft pt-3">
              <Button
                size="sm"
                tone="ghost"
                disabled={safeIndex === 0}
                onClick={() => setIndex(safeIndex - 1)}
              >
                السؤال السابق
              </Button>
              <Button
                size="sm"
                tone="ghost"
                disabled={safeIndex >= filtered.length - 1}
                onClick={() => setIndex(safeIndex + 1)}
              >
                السؤال التالي
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  )
}
