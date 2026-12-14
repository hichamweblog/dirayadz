import { CheckIcon } from '#/components/layout/icons'
import type { ExamQuestionView } from '#/features/learning/server/exam.fns'

export function ExamQuestionNavigation({
  questions,
  activeIndex,
  attemptedSubQuestionIds,
  variant,
  onSelect,
}: {
  questions: ExamQuestionView[]
  activeIndex: number
  attemptedSubQuestionIds: ReadonlySet<string>
  variant: 'mobile' | 'sidebar'
  onSelect: (index: number) => void
}) {
  return (
    <nav
      aria-label="ترقيم أسئلة الامتحان"
      className={variant === 'sidebar' ? 'grid gap-1.5' : 'flex flex-wrap gap-1.5'}
    >
      {questions.map((item, index) => {
        const isCurrent = index === activeIndex
        const isDone =
          item.subQuestions.length > 0 &&
          item.subQuestions.every((sub) => attemptedSubQuestionIds.has(sub.id))
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(index)}
            aria-current={isCurrent ? 'step' : undefined}
            aria-label={`السؤال ${index + 1}`}
            className={`inline-flex min-h-12 items-center justify-center gap-1 rounded-[8px] border px-3 text-[15px] font-bold tabular ${
              variant === 'sidebar' ? 'w-full justify-start' : 'min-w-12'
            } ${
              isCurrent
                ? 'border-primary bg-primary text-on-primary'
                : isDone
                  ? 'border-success/50 bg-success-soft text-success'
                  : 'border-border bg-surface text-text hover:bg-surface-soft'
            }`}
          >
            {isDone && !isCurrent ? <CheckIcon className="h-4 w-4" /> : null}
            <span>{index + 1}</span>
          </button>
        )
      })}
    </nav>
  )
}
