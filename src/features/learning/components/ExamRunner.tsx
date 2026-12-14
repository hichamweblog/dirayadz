import { useState } from 'react'
import { CheckIcon } from '#/components/layout/icons'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  SectionTitle,
} from '#/components/ui/primitives'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import { ExamSubQuestion } from './ExamSubQuestion'
import { BookSegments, InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'

const KIND_LABELS: Record<string, string> = {
  bac: 'بكالوريا سابقة',
  suggested: 'أسئلة مقترحة',
  extraction: 'استخراج من السندات',
}

type KindFilter = 'all' | ExamQuestionView['kind']

export function ExamRunner({
  questions,
  attempts,
  onActiveItemChange,
}: {
  questions: ExamQuestionView[]
  attempts: ExamAttemptView[]
  onActiveItemChange?: (itemId: string | null) => void
}) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [index, setIndex] = useState(0)

  if (questions.length === 0) {
    return (
      <EmptyState
        title="لا توجد أسئلة امتحان منشورة"
        description="لم تُضف أسئلة بكالوريا أو أسئلة مقترحة لهذه الوحدة بعد."
      />
    )
  }

  const availableKinds = (['bac', 'suggested', 'extraction'] as const).filter((kind) =>
    questions.some((question) => question.kind === kind),
  )
  const filtered =
    kindFilter === 'all' ? questions : questions.filter((question) => question.kind === kindFilter)
  const safeIndex = Math.min(index, Math.max(filtered.length - 1, 0))
  const question = filtered[safeIndex] ?? filtered[0]

  const attemptedSubIds = new Set(attempts.map((attempt) => attempt.subQuestionId))
  const completedCount = filtered.filter((item) =>
    item.subQuestions.every((sub) => attemptedSubIds.has(sub.id)),
  ).length
  const pct = filtered.length > 0 ? Math.round((completedCount / filtered.length) * 100) : 0

  function selectIndex(next: number) {
    const clamped = Math.max(0, Math.min(next, filtered.length - 1))
    setIndex(clamped)
    onActiveItemChange?.(filtered[clamped]?.id ?? null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function selectKind(nextKind: KindFilter) {
    setKindFilter(nextKind)
    setIndex(0)
  }

  if (!question) return null

  const showSeparatePassage =
    Boolean(question.passage) &&
    (!question.sourceText || !question.passage?.includes(question.sourceText.body.slice(0, 24)))
  const showMainPrompt =
    question.subQuestions.length !== 1 || question.subQuestions[0]?.prompt !== question.prompt

  return (
    <div className="mx-auto max-w-[720px] space-y-5">
      <SectionTitle
        title="الامتحان"
        hint="سؤال واحد في كل مرة — أجب عن المطلوب ثم اكشف الإجابة النموذجية، دون سلم تنقيط رقمي."
        action={
          <Badge>
            {safeIndex + 1} / {filtered.length}
          </Badge>
        }
      />

      {availableKinds.length > 1 ? (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">تصفية نوع الأسئلة</legend>
          <button
            type="button"
            onClick={() => selectKind('all')}
            aria-pressed={kindFilter === 'all'}
            className={`min-h-[44px] rounded-[8px] border px-3 text-[15px] font-semibold ${
              kindFilter === 'all'
                ? 'border-primary bg-primary text-on-primary'
                : 'border-border bg-canvas text-text'
            }`}
          >
            الكل ({questions.length})
          </button>
          {availableKinds.map((kind) => {
            const count = questions.filter((q) => q.kind === kind).length
            return (
              <button
                key={kind}
                type="button"
                onClick={() => selectKind(kind)}
                aria-pressed={kindFilter === kind}
                className={`min-h-[44px] rounded-[8px] border px-3 text-[15px] font-semibold ${
                  kindFilter === kind
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-canvas text-text'
                }`}
              >
                {KIND_LABELS[kind] ?? kind} ({count})
              </button>
            )
          })}
        </fieldset>
      ) : null}

      <ProgressBar
        value={pct}
        label={`التقدّم في هذه السلسلة (${completedCount} من ${filtered.length})`}
      />

      {filtered.length > 1 ? (
        <nav aria-label="ترقيم أسئلة الامتحان" className="flex flex-wrap gap-1.5">
          {filtered.map((item, idx) => {
            const isCurrent = idx === safeIndex
            const isDone = item.subQuestions.every((sub) => attemptedSubIds.has(sub.id))
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectIndex(idx)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`السؤال ${idx + 1}`}
                className={`inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-[8px] border px-2.5 text-[15px] font-bold tabular ${
                  isCurrent
                    ? 'border-primary bg-primary text-on-primary'
                    : isDone
                      ? 'border-success/50 bg-success-soft text-success'
                      : 'border-border bg-canvas text-text hover:bg-surface-soft'
                }`}
              >
                {isDone && !isCurrent ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                <span>{idx + 1}</span>
              </button>
            )
          })}
        </nav>
      ) : null}

      <Card key={question.id} className="space-y-4 border-2 border-primary/15">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{KIND_LABELS[question.kind] ?? question.kind}</Badge>
          {question.year ? <Badge>{question.year}</Badge> : null}
          {question.topic ? <Badge tone="success">{question.topic}</Badge> : null}
        </div>

        {question.sourceText ? <ScripturalSourceCard source={question.sourceText} /> : null}

        {showSeparatePassage && question.passage ? (
          <div className="rounded-[10px] border border-border bg-surface-soft p-4">
            <p className="mb-1.5 text-[14px] font-bold text-primary">السند والسياق</p>
            <BookSegments body={question.passage} />
          </div>
        ) : null}

        {showMainPrompt ? (
          <p className="text-[19px] leading-8 font-medium text-text">
            <InlineFormattedText text={question.prompt} />
          </p>
        ) : null}

        {question.methodologyTip ? (
          <p className="rounded-[8px] border-s-4 border-[#c98a00] bg-warning-soft/70 px-3.5 py-2.5 text-[16px] leading-7 text-text">
            <strong className="font-bold text-warning">نصيحة التصحيح: </strong>
            <InlineFormattedText text={question.methodologyTip} />
          </p>
        ) : null}

        <ol className="space-y-3">
          {question.subQuestions.map((sub) => (
            <li key={sub.id}>
              <ExamSubQuestion
                subQuestion={sub}
                attempt={attempts.find((attempt) => attempt.subQuestionId === sub.id) ?? null}
                onFocusItem={() => onActiveItemChange?.(question.id)}
              />
            </li>
          ))}
        </ol>

        {filtered.length > 1 ? (
          <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              size="sm"
              tone="ghost"
              disabled={safeIndex === 0}
              onClick={() => selectIndex(safeIndex - 1)}
            >
              السؤال السابق
            </Button>
            <Button
              size="sm"
              tone="secondary"
              disabled={safeIndex >= filtered.length - 1}
              onClick={() => selectIndex(safeIndex + 1)}
            >
              السؤال التالي
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
