import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, EmptyState, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  STATUS_LABELS,
  STATUS_TONES,
  sortCmsRows,
  toReligiousTexts,
} from '#/features/admin/logic/wysiwyg'
import {
  BookSegments,
  InlineFormattedText,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import type { ReligiousText } from '#/features/learning/server/lesson.fns'
import { DuplicateQuestion } from './DuplicateQuestion'
import { ExamInlineEditor } from './ExamInlineEditor'
import { blank, type CmsRow, type FormState, fromRow } from './form-state'
import { ItemVisibilityActions, type VisibilityToggleFn } from './ItemVisibilityActions'

const KIND_LABELS: Record<string, string> = {
  bac: 'منسوب إلى البكالوريا',
  suggested: 'أسئلة مقترحة',
  extraction: 'استخراج من السندات',
}

type KindFilter = 'all' | 'missing_tip' | 'bac' | 'suggested' | 'extraction'

function ExamQuestionCard({
  question,
  subQuestions,
  modelAnswers,
  sourceText,
  hasMultiple,
  isFirst,
  isLast,
  busy,
  onEdit,
  onToggleVisibility,
  onDelete,
  onPrev,
  onNext,
}: {
  question: CmsRow
  subQuestions: CmsRow[]
  modelAnswers: CmsRow[]
  sourceText: ReligiousText | null
  hasMultiple: boolean
  isFirst: boolean
  isLast: boolean
  busy?: boolean
  onEdit: () => void
  onToggleVisibility?: () => void
  onDelete?: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const kind = String(question.kind ?? 'bac')
  const status = String(question.status ?? 'draft')
  const isHidden = status === 'archived'
  const passage = typeof question.passage === 'string' ? question.passage : null
  const prompt = String(question.prompt ?? '')
  const methodologyTip =
    typeof question.methodology_tip === 'string' ? question.methodology_tip : null
  const showSeparatePassage =
    Boolean(passage) && (!sourceText || !passage?.includes(sourceText.body.slice(0, 24)))
  const showMainPrompt =
    Boolean(prompt.trim()) &&
    (subQuestions.length !== 1 || String(subQuestions[0]?.prompt ?? '') !== prompt)

  return (
    <Card
      className={`space-y-4 border-2 ${
        isHidden ? 'border-dashed border-muted bg-surface-tint/70 opacity-85' : 'border-primary/15'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{KIND_LABELS[kind] ?? kind}</Badge>
          {question.year ? <Badge>{String(question.year)}</Badge> : null}
          {question.topic ? <Badge tone="success">{String(question.topic)}</Badge> : null}
          {question.source ? (
            <Badge>
              <bdi>{String(question.source)}</bdi>
            </Badge>
          ) : null}
          <Badge tone={STATUS_TONES[status] ?? 'neutral'}>
            {isHidden ? 'مخفي عن الطالب' : (STATUS_LABELS[status] ?? status)}
          </Badge>
          {!methodologyTip?.trim() ? <Badge tone="warning">ناقص تنبيه منهجي</Badge> : null}
        </div>
        <ItemVisibilityActions
          hidden={isHidden}
          busy={busy}
          hideLabel="إخفاء السؤال"
          showLabel="إظهار السؤال"
          editLabel="تعديل السؤال مباشرة"
          deleteLabel="حذف السؤال"
          onToggleVisibility={onToggleVisibility}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>

      {sourceText ? <ScripturalSourceCard source={sourceText} /> : null}

      {showSeparatePassage && passage ? (
        <div className="rounded-card border-2 border-border bg-surface-soft p-4">
          <p className="mb-1.5 text-[14px] font-bold text-primary">السند والسياق</p>
          <BookSegments body={passage} />
        </div>
      ) : null}

      {showMainPrompt ? (
        <p className="text-[19px] leading-8 font-medium text-text">
          <InlineFormattedText text={prompt} />
        </p>
      ) : null}

      {methodologyTip ? (
        <p className="rounded-control border-2 border-warning bg-warning-soft px-3.5 py-2.5 text-[16px] leading-7 text-text">
          <strong className="font-bold text-warning">تنبيه منهجي: </strong>
          <InlineFormattedText text={methodologyTip} />
        </p>
      ) : null}

      {subQuestions.length > 1 ? (
        <p className="text-[14px] font-semibold text-secondary">
          الأجزاء الفرعية ({subQuestions.length}) — تُعرض معاً للطالب في مساحة إجابة واحدة موحّدة:
        </p>
      ) : null}

      <ol className="space-y-3">
        {subQuestions.map((sub) => {
          const answerRow = modelAnswers.find(
            (ans) => String(ans.sub_question_id) === String(sub.id),
          )
          const rawCriteria = answerRow?.self_check_criteria ?? answerRow?.criteria
          const criteria = Array.isArray(rawCriteria) ? (rawCriteria as string[]) : []
          const answerText =
            typeof answerRow?.model_answer === 'string' ? answerRow.model_answer : ''
          return (
            <li
              key={String(sub.id)}
              className="space-y-2.5 rounded-control border-2 border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{String(sub.label ?? '1')}</Badge>
                {sub.command_verb ? (
                  <Badge tone="info">{String(sub.command_verb)}</Badge>
                ) : (
                  <Badge tone="warning">ناقص فعل الأمر</Badge>
                )}
                {criteria.length === 0 ? <Badge tone="warning">ناقصة معايير التحقق</Badge> : null}
              </div>
              <p className="text-[18px] leading-8 font-medium text-text">
                <InlineFormattedText text={String(sub.prompt ?? '')} />
              </p>
              <div className="space-y-2 rounded-control border-2 border-border bg-surface-soft p-3.5">
                <p className="text-[14px] font-bold text-secondary">
                  الإجابة النموذجية (سرية قبل الكشف)
                </p>
                {answerText ? (
                  <BookSegments body={answerText} />
                ) : (
                  <p className="text-[15px] text-muted">لم تُضف إجابة نموذجية بعد.</p>
                )}
                {criteria.length > 0 ? (
                  <div className="border-t border-border/80 pt-2">
                    <p className="mb-1 text-[13px] font-bold text-muted">عناصر التصحيح الذاتي:</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {criteria.map((criterion) => (
                        <li key={criterion}>
                          <Badge>{criterion}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>

      {hasMultiple ? (
        <div className="flex justify-between border-t border-border-soft pt-3">
          <Button size="sm" tone="ghost" disabled={isFirst} onClick={onPrev}>
            السؤال السابق
          </Button>
          <Button size="sm" tone="ghost" disabled={isLast} onClick={onNext}>
            السؤال التالي
          </Button>
        </div>
      ) : null}
    </Card>
  )
}

export function ExamWysiwygTab({
  examQuestions,
  examSubQuestions,
  modelAnswers,
  texts,
  busy,
  focusItemId,
  onSave,
  onToggleVisibility,
  onDelete,
}: {
  examQuestions: CmsRow[]
  examSubQuestions: CmsRow[]
  modelAnswers: CmsRow[]
  texts: CmsRow[]
  busy: boolean
  focusItemId: string | null
  onSave: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
  onToggleVisibility?: VisibilityToggleFn
  onDelete: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const sorted = sortCmsRows(examQuestions)
  const textViews = toReligiousTexts(texts)
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [index, setIndex] = useState(0)
  const [editing, setEditing] = useState<string | null | undefined>(undefined)
  const appliedFocusRef = useRef<string | null>(null)

  useEffect(() => {
    if (!focusItemId) {
      appliedFocusRef.current = null
      return
    }
    if (appliedFocusRef.current === focusItemId) return
    const parentSub = examSubQuestions.find((sub) => String(sub.id) === focusItemId)
    const targetQuestionId = parentSub ? String(parentSub.question_id) : focusItemId
    const idx = sorted.findIndex((item) => String(item.id) === targetQuestionId)
    if (idx >= 0) {
      appliedFocusRef.current = focusItemId
      setKindFilter('all')
      setIndex(idx)
      setEditing(targetQuestionId)
    }
  }, [focusItemId, sorted, examSubQuestions])

  const filtered =
    kindFilter === 'all'
      ? sorted
      : kindFilter === 'missing_tip'
        ? sorted.filter(
            (item) => typeof item.methodology_tip !== 'string' || !item.methodology_tip.trim(),
          )
        : sorted.filter((item) => String(item.kind) === kindFilter)
  const safeIndex = Math.min(index, Math.max(filtered.length - 1, 0))
  const current = filtered[safeIndex]

  if (sorted.length === 0 && editing === undefined) {
    return (
      <div className="mx-auto max-w-[780px] space-y-4">
        <EmptyState
          title="لا توجد أسئلة امتحان في هذه الوحدة"
          description="أضف أول سؤال بكالوريا أو سؤال مقترح بإجابته النموذجية."
          action={<Button onClick={() => setEditing(null)}>+ سؤال امتحان جديد</Button>}
        />
      </div>
    )
  }

  const rowSubs = current
    ? sortCmsRows(examSubQuestions.filter((sub) => String(sub.question_id) === String(current.id)))
    : []
  const sourceText =
    current && typeof current.text_id === 'string'
      ? (textViews.find((item) => item.id === current.text_id) ?? null)
      : null

  return (
    <div className="mx-auto max-w-[780px] space-y-5">
      <SectionTitle
        title="4. أجب بمنهجية — التحضير للبكالوريا"
        hint="تُعرض الأسئلة متعددة الأجزاء للطالب في مساحة إجابة واحدة موحّدة مع «تنبيه منهجي» ومعايير التصحيح الذاتي."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {current && editing === undefined && (
              <DuplicateQuestion
                entity="exam_question"
                position={sorted.length}
                values={fromRow('exam_question', current, [], undefined, rowSubs, modelAnswers)}
                onOpen={() => setEditing(null)}
              />
            )}
            {filtered.length > 0 ? (
              <Badge>
                {safeIndex + 1} / {filtered.length}
              </Badge>
            ) : null}
            <Button size="sm" tone="secondary" onClick={() => setEditing(null)}>
              + سؤال امتحان جديد
            </Button>
          </div>
        }
      />

      {sorted.length > 0 ? (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">تصفية نوع أسئلة الامتحان</legend>
          {(['all', 'missing_tip', 'bac', 'suggested', 'extraction'] as const).map((kind) => {
            const count =
              kind === 'all'
                ? sorted.length
                : kind === 'missing_tip'
                  ? sorted.filter(
                      (q) => typeof q.methodology_tip !== 'string' || !q.methodology_tip.trim(),
                    ).length
                  : sorted.filter((q) => String(q.kind) === kind).length
            if (kind !== 'all' && count === 0) return null
            const label =
              kind === 'all'
                ? 'الكل'
                : kind === 'missing_tip'
                  ? 'ناقص تنبيه منهجي'
                  : (KIND_LABELS[kind] ?? kind)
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
                {label} ({count})
              </button>
            )
          })}
        </fieldset>
      ) : null}

      {filtered.length > 1 ? (
        <nav aria-label="أرقام أسئلة الامتحان" className="flex flex-wrap gap-1.5">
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
          <ExamInlineEditor
            key={editing ?? 'new-exam'}
            editingId={editing}
            initialValues={
              editing && current
                ? fromRow('exam_question', current, [], undefined, rowSubs, modelAnswers)
                : blank('exam_question', null, sorted.length)
            }
            texts={textViews}
            busy={busy}
            onSave={async (vals) => {
              const savedId = await onSave('exam_question', editing, vals)
              if (savedId) setEditing(undefined)
            }}
            onToggleVisibility={
              editing && onToggleVisibility
                ? async () => {
                    const rawQ = sorted.find((q) => String(q.id) === editing)
                    await onToggleVisibility('exam_question', editing, rawQ?.status === 'archived')
                  }
                : undefined
            }
            onDelete={
              editing
                ? async () => {
                    if (await onDelete('exam_question', editing)) setEditing(undefined)
                  }
                : undefined
            }
            onCancel={() => setEditing(undefined)}
          />
        </Card>
      ) : current ? (
        <ExamQuestionCard
          question={current}
          subQuestions={rowSubs}
          modelAnswers={modelAnswers}
          sourceText={sourceText}
          hasMultiple={filtered.length > 1}
          isFirst={safeIndex === 0}
          isLast={safeIndex >= filtered.length - 1}
          busy={busy}
          onEdit={() => setEditing(String(current.id))}
          onToggleVisibility={
            onToggleVisibility
              ? () =>
                  void onToggleVisibility(
                    'exam_question',
                    String(current.id),
                    current.status === 'archived',
                  )
              : undefined
          }
          onDelete={() => void onDelete('exam_question', String(current.id))}
          onPrev={() => setIndex(safeIndex - 1)}
          onNext={() => setIndex(safeIndex + 1)}
        />
      ) : null}
    </div>
  )
}
