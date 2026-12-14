import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { LockIcon } from '#/components/layout/icons'
import { Alert, Button, Card, EmptyState } from '#/components/ui/primitives'
import { ExamRunner } from '#/features/learning/components/ExamRunner'
import { LessonReader } from '#/features/learning/components/LessonReader'
import { PracticeRunner } from '#/features/learning/components/PracticeRunner'
import { ReportDialog } from '#/features/learning/components/ReportDialog'
import { ReviewPanel } from '#/features/learning/components/ReviewPanel'
import { getUnitExamFn } from '#/features/learning/server/exam.fns'
import { getUnitLessonFn } from '#/features/learning/server/lesson.fns'
import { getUnitPracticeFn } from '#/features/learning/server/practice.fns'
import {
  completeReadingFn,
  completeSectionFn,
  touchProgressFn,
} from '#/features/learning/server/progress.fns'
import { getUnitReviewFn } from '#/features/learning/server/review.fns'

const tabSchema = z.object({
  tab: z.enum(['lesson', 'review', 'practice', 'exam']).default('lesson'),
})

const TABS = [
  { value: 'lesson', label: 'الدرس' },
  { value: 'review', label: 'المراجعة' },
  { value: 'practice', label: 'التدريب' },
  { value: 'exam', label: 'الامتحان' },
] as const

export const Route = createFileRoute('/_app/units/$unitId')({
  validateSearch: (search: Record<string, unknown>) => tabSchema.parse(search),
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: async ({ params, deps }) => {
    const unitId = params.unitId
    if (deps.tab === 'review')
      return { tab: deps.tab, result: await getUnitReviewFn({ data: { unitId } }) }
    if (deps.tab === 'practice')
      return { tab: deps.tab, result: await getUnitPracticeFn({ data: { unitId } }) }
    if (deps.tab === 'exam')
      return { tab: deps.tab, result: await getUnitExamFn({ data: { unitId } }) }
    return { tab: 'lesson' as const, result: await getUnitLessonFn({ data: { unitId } }) }
  },
  component: UnitPage,
})

function UnitPage() {
  const { tab, result } = Route.useLoaderData()
  const { unitId } = Route.useParams()
  const [completing, setCompleting] = useState(false)
  const [readingCompletedAt, setReadingCompletedAt] = useState<string | null>(null)
  const [activeItemId, setActiveItemId] = useState<string | null>(null)

  useEffect(() => {
    setReadingCompletedAt(null)
    setActiveItemId(null)
    void touchProgressFn({ data: { unitId, tab, itemId: null } })
  }, [unitId, tab])

  if (!result.ok) {
    return (
      <div className="space-y-4">
        <Alert tone="warning" title="تعذّر تحميل الوحدة">
          {result.message}
        </Alert>
        <Link to="/units" className="font-semibold text-link underline">
          العودة إلى فهرس الوحدات
        </Link>
      </div>
    )
  }

  const payload = result.data

  if (!payload.accessible) {
    return <LockedUnit unitId={unitId} title={payload.unitTitle} />
  }

  const unitTitle = payload.unitTitle
  const officialUnitNumbers = 'officialUnitNumbers' in payload ? payload.officialUnitNumbers : []

  const readingValue =
    tab === 'lesson' && 'progress' in payload
      ? (readingCompletedAt ?? payload.progress.readingCompletedAt)
      : null

  async function handleCompleteReading() {
    setCompleting(true)
    const response = await completeReadingFn({ data: { unitId } })
    if (response.ok) setReadingCompletedAt(response.data.completedAt)
    setCompleting(false)
  }

  async function handleCompleteSection(sectionId: string) {
    await completeSectionFn({ data: { unitId, sectionId } })
  }

  function handleTouchSection(sectionId: string) {
    setActiveItemId(sectionId)
    void touchProgressFn({ data: { unitId, tab: 'lesson', itemId: sectionId } })
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/units" className="text-[15px] font-semibold text-link underline">
            الوحدات
          </Link>
          <span aria-hidden="true" className="text-muted">
            /
          </span>
          <span className="text-[15px] text-muted">{unitTitle}</span>
        </div>
        <h1 className="text-[26px] leading-9">{unitTitle}</h1>
        {officialUnitNumbers.length > 0 ? (
          <p className="text-[15px] text-muted">
            الوحدات الوزارية: {officialUnitNumbers.join('، ')}
          </p>
        ) : null}
      </header>

      <nav
        aria-label="تبويبات الوحدة"
        className="sticky top-[68px] z-20 -mx-1 bg-surface/95 px-1 py-1 backdrop-blur md:top-[104px]"
      >
        <ul className="flex gap-1 overflow-x-auto">
          {TABS.map((item) => (
            <li key={item.value}>
              <Link
                to="/units/$unitId"
                params={{ unitId }}
                search={{ tab: item.value }}
                className="flex min-h-12 items-center justify-center whitespace-nowrap rounded-[8px] border border-border px-4 text-[16px] font-semibold text-muted"
                activeProps={{
                  className: 'bg-primary text-on-primary border-primary',
                  'aria-current': 'page',
                }}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tab === 'lesson' && 'blocks' in payload ? (
        <LessonReader
          key={unitId}
          data={{
            unitId,
            unitTitle: payload.unitTitle,
            officialUnitNumbers: payload.officialUnitNumbers,
            objective: payload.unit.objective ?? null,
            sections: payload.sections,
            blocks: payload.blocks,
            memorization: payload.memorization,
            tables: payload.tables,
            distinctionTables: payload.distinctionTables,
            texts: payload.texts,
            rules: payload.rules,
            benefits: payload.benefits,
            readingCompletedAt: readingValue,
            completedSectionIds: payload.progress.completedSectionIds,
            lastItemId: payload.progress.lastItemId,
          }}
          completing={completing}
          onCompleteReading={() => void handleCompleteReading()}
          onCompleteSection={handleCompleteSection}
          onTouchSection={handleTouchSection}
        />
      ) : null}

      {tab === 'review' && 'flashcards' in payload ? (
        <ReviewPanel
          key={unitId}
          unitId={unitId}
          mindmap={payload.mindmap}
          memorization={payload.memorization}
          flashcards={payload.flashcards}
          counts={payload.counts}
        />
      ) : null}

      {tab === 'practice' && 'items' in payload ? (
        <PracticeRunner
          key={unitId}
          items={payload.items}
          stats={payload.stats}
          onActiveItemChange={setActiveItemId}
        />
      ) : null}

      {tab === 'exam' && 'questions' in payload ? (
        <ExamRunner
          key={unitId}
          questions={payload.questions}
          attempts={payload.attempts}
          onActiveItemChange={setActiveItemId}
        />
      ) : null}

      <div className="border-t border-border pt-4">
        <ReportDialog unitId={unitId} tab={tab} itemId={activeItemId} />
      </div>
    </div>
  )
}

function LockedUnit({ unitId, title }: { unitId: string; title: string }) {
  return (
    <div className="mx-auto max-w-[620px] space-y-4 py-8">
      <EmptyState
        title={title}
        description="هذه الوحدة من وحدات اشتراك موسم البكالوريا. فعّل الاشتراك لتفتح الدرس والمراجعة والتدريب والامتحان."
        action={
          <Link
            to="/account/subscription"
            className="inline-flex h-[52px] items-center gap-2 rounded-[8px] bg-primary px-6 text-[17px] font-semibold text-on-primary"
          >
            <LockIcon /> تفعيل الاشتراك
          </Link>
        }
      />
      <Card className="text-center">
        <Button tone="ghost" onClick={() => window.history.back()}>
          رجوع
        </Button>
        <p className="mt-2 text-[15px] text-muted">
          معرّف الوحدة: <bdi dir="ltr">{unitId}</bdi>
        </p>
      </Card>
    </div>
  )
}
