import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  SectionTitle,
} from '#/components/ui/primitives'
import { hasAttemptedSubQuestion } from '#/features/learning/logic/exam-presentation'
import type { ExamAttemptView, ExamQuestionView } from '#/features/learning/server/exam.fns'
import { ExamQuestionContent } from './ExamQuestionContent'
import { ExamQuestionNavigation } from './ExamQuestionNavigation'
import { InlineFormattedText } from './lesson/BookSegments'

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
  const [locallyAttemptedSubQuestionIds, setLocallyAttemptedSubQuestionIds] = useState<Set<string>>(
    new Set(),
  )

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

  const attemptedSubIds = new Set([
    ...attempts.map((attempt) => attempt.subQuestionId),
    ...locallyAttemptedSubQuestionIds,
  ])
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

  const questionHasAttempt = hasAttemptedSubQuestion(
    question.subQuestions.map((sub) => sub.id),
    attemptedSubIds,
  )

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <SectionTitle
        title="الامتحان"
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
            className={`min-h-12 rounded-[8px] border px-3 text-[15px] font-semibold ${
              kindFilter === 'all'
                ? 'border-primary bg-primary text-on-primary'
                : 'border-border bg-surface text-text'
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
                className={`min-h-12 rounded-[8px] border px-3 text-[15px] font-semibold ${
                  kindFilter === kind
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-surface text-text'
                }`}
              >
                {KIND_LABELS[kind] ?? kind} ({count})
              </button>
            )
          })}
        </fieldset>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="min-w-0 space-y-4">
          <div className="space-y-4 lg:hidden">
            <ProgressBar
              value={pct}
              label={`التقدّم في هذه السلسلة (${completedCount} من ${filtered.length})`}
            />
            {filtered.length > 1 ? (
              <ExamQuestionNavigation
                questions={filtered}
                activeIndex={safeIndex}
                attemptedSubQuestionIds={attemptedSubIds}
                variant="mobile"
                onSelect={selectIndex}
              />
            ) : null}
          </div>

          <Card key={question.id} className="space-y-4 border-2 border-primary/15">
            <ExamQuestionContent
              question={question}
              attempts={attempts}
              onAttemptSaved={(subQuestionId) =>
                setLocallyAttemptedSubQuestionIds((current) => new Set(current).add(subQuestionId))
              }
              onFocusItem={() => onActiveItemChange?.(question.id)}
            />

            {questionHasAttempt && question.methodologyTip ? (
              <p className="rounded-[8px] border-s-4 border-[#c98a00] bg-warning-soft/70 px-3.5 py-2.5 text-[16px] leading-7 text-text">
                <strong className="font-bold text-warning">نصيحة التصحيح: </strong>
                <InlineFormattedText text={question.methodologyTip} />
              </p>
            ) : null}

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

        <aside className="hidden space-y-4 lg:block">
          <Card className="space-y-4 p-4">
            <ProgressBar
              value={pct}
              label={`التقدّم في هذه السلسلة (${completedCount} من ${filtered.length})`}
            />
            {filtered.length > 1 ? (
              <ExamQuestionNavigation
                questions={filtered}
                activeIndex={safeIndex}
                attemptedSubQuestionIds={attemptedSubIds}
                variant="sidebar"
                onSelect={selectIndex}
              />
            ) : null}
          </Card>
        </aside>
      </div>
    </div>
  )
}
