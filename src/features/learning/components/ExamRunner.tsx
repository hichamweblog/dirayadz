import { useEffect, useState } from 'react'
import {
  Button,
  EmptyState,
  inputClass,
  ProgressBar,
  SectionTitle,
} from '#/components/ui/primitives'
import { formats, latestBy } from '../logic/path'
import type { ExamAttemptView, ExamQuestionView } from '../server/exam.fns'
import { Attribution } from './Attribution'
import { ExamQuestionContent } from './ExamQuestionContent'
import { ExamQuestionNavigation } from './ExamQuestionNavigation'

type Props = {
  questions: ExamQuestionView[]
  attempts: ExamAttemptView[]
  initialId: string | null
  scope: string
  onActiveItemChange: (id: string | null) => void
}

export function ExamRunner({ questions, attempts, initialId, scope, onActiveItemChange }: Props) {
  const [kind, setKind] = useState('')
  const [year, setYear] = useState('')
  const [active, setActive] = useState(initialId)
  const [latest, setLatest] = useState(() => latestBy(attempts, (a) => a.subQuestionId))
  const kinds = [...new Set(questions.map((q) => q.kind))]
  const years = [
    ...new Set(questions.flatMap((q) => (q.year && (!kind || kind === q.kind) ? [q.year] : []))),
  ].sort((a, b) => b - a)
  const filtered = questions.filter(
    (q) => (!kind || q.kind === kind) && (!year || q.year === Number(year)),
  )
  const index = Math.max(
    0,
    filtered.findIndex((q) => q.id === active),
  )
  const question = filtered[index]
  const published = filtered.filter((q) => !q.draft).length
  const completed = filtered.filter((q) => q.subQuestions.every((s) => latest.has(s.id))).length
  useEffect(() => {
    if (question) onActiveItemChange(question.id)
  }, [question, onActiveItemChange])
  if (!question)
    return (
      <EmptyState
        title="لا توجد أسئلة كتابية متاحة"
        description="يمكنك متابعة الدرس أو التدريب في هذه الوحدة."
      />
    )
  function select(i: number) {
    setActive(filtered[i].id)
    requestAnimationFrame(() => {
      const title = document.getElementById('exam-position')
      title?.focus({ preventScroll: true })
      title?.scrollIntoView({ block: 'start' })
    })
  }
  const navigation = {
    questions: filtered,
    activeIndex: index,
    attemptedSubQuestionIds: new Set(latest.keys()),
    onSelect: select,
  }
  return (
    <div className="mx-auto max-w-[1080px] space-y-4">
      <SectionTitle
        title="التحضير الكتابي للبكالوريا"
        hint="اكتب إجابتك، ثم قارنها بالنموذج وقيّم ما تحتاج إلى مراجعته."
      />
      <details className="border-y-2 border-border">
        <summary className="py-3 text-base text-link">
          تصفية الأسئلة · {kind ? formats[kind as ExamQuestionView['kind']] : 'كل الأنواع'} {year}
        </summary>
        <div className="grid gap-3 pb-4 sm:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1">
            نوع السؤال
            <select
              className={inputClass}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value)
                setYear('')
                setActive(null)
              }}
            >
              <option value="">الكل ({questions.length})</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {formats[k]} ({questions.filter((q) => q.kind === k).length})
                </option>
              ))}
            </select>
          </label>
          {years.length && (!kind || kind === 'bac') ? (
            <label className="flex min-w-0 flex-col gap-1">
              السنة
              <select
                className={inputClass}
                value={year}
                onChange={(e) => {
                  setYear(e.target.value)
                  setActive(null)
                }}
              >
                <option value="">كل السنوات</option>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </details>
      {published < filtered.length ? (
        <p className="rounded-control border-2 border-warning bg-warning-soft p-3 text-warning">
          معاينة المالك · {published} منشور للطلبة المؤهلين · {filtered.length - published} ضمن
          المسودات
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <aside className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
          <ProgressBar
            value={Math.round((100 * completed) / filtered.length)}
            label={`حاولت كل أجزاء ${completed} من ${filtered.length} أسئلة`}
          />
          <details className="lg:hidden">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold text-link">
              انتقل إلى سؤال · الحالي {index + 1} من {filtered.length}
            </summary>
            <ExamQuestionNavigation {...navigation} variant="mobile" />
          </details>
          <div className="hidden lg:block">
            <ExamQuestionNavigation {...navigation} variant="sidebar" />
          </div>
        </aside>
        <article key={question.id} className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
          <h3 tabIndex={-1} id="exam-position" className="text-xl text-secondary">
            السؤال {index + 1} من {filtered.length}
          </h3>
          <Attribution
            format={question.kind}
            year={question.year}
            source={question.source}
            draft={question.draft}
          />
          <ExamQuestionContent
            question={question}
            scope={scope}
            attempts={[...latest.values()]}
            onAttemptSaved={(a) => setLatest((current) => new Map(current).set(a.subQuestionId, a))}
            onFocusItem={() => setActive(question.id)}
          />
          {filtered.length > 1 ? (
            <div className="flex flex-wrap justify-between gap-2 border-t-2 border-border pt-4">
              <Button tone="ghost" disabled={index === 0} onClick={() => select(index - 1)}>
                السابق
              </Button>
              <Button
                tone="secondary"
                disabled={index === filtered.length - 1}
                onClick={() => select(index + 1)}
              >
                السؤال التالي
              </Button>
            </div>
          ) : null}
        </article>
      </div>
    </div>
  )
}
