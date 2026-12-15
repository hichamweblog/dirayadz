import { getRouteApi, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { LockIcon } from '#/components/layout/icons'
import { Alert, Button, Card, EmptyState } from '#/components/ui/primitives'
import { ExamRunner } from '#/features/learning/components/ExamRunner'
import { LessonReader } from '#/features/learning/components/LessonReader'
import { PracticeRunner } from '#/features/learning/components/PracticeRunner'
import { ReportDialog } from '#/features/learning/components/ReportDialog'
import { ReviewPanel } from '#/features/learning/components/ReviewPanel'
import { UnitPath } from '#/features/learning/components/UnitPath'
import { type Mode, modes } from '#/features/learning/logic/path'
import {
  completeReadingFn,
  completeSectionFn,
  touchProgressFn,
} from '#/features/learning/server/progress.fns'

const Route = getRouteApi('/_app/units/$unitId')

const TABS = (Object.keys(modes) as Mode[]).map((value) => ({ value, label: modes[value] }))

export function UnitScreen() {
  const { tab, result } = Route.useLoaderData()
  const { unitId } = Route.useParams()
  const { item } = Route.useSearch()
  const [saveError, setSaveError] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [readingCompletedAt, setReadingCompletedAt] = useState<string | null>(null)
  const [activeItemId, setActiveItemId] = useState<string | null>(null)

  const touch = useCallback(
    (itemId: string | null) => {
      if (tab === 'overview') return
      setActiveItemId(
        tab === 'lesson' && (itemId === 'book-intro' || itemId === 'book-synthesis')
          ? null
          : itemId,
      )
      void touchProgressFn({ data: { unitId, tab, itemId } })
        .then((r) => setSaveError(!r.ok))
        .catch(() => setSaveError(true))
    },
    [unitId, tab],
  )
  useEffect(() => {
    setReadingCompletedAt(null)
    if (result.ok && result.data.accessible && tab === 'review') touch(null)
  }, [touch, tab, result])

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
    try {
      const response = await completeReadingFn({ data: { unitId } })
      setSaveError(!response.ok)
      if (response.ok) setReadingCompletedAt(response.data.completedAt)
    } catch {
      setSaveError(true)
    } finally {
      setCompleting(false)
    }
  }

  async function handleCompleteSection(sectionId: string) {
    try {
      const response = await completeSectionFn({ data: { unitId, sectionId } })
      setSaveError(!response.ok)
      return response.ok
    } catch {
      setSaveError(true)
      return false
    }
  }

  return (
    <div className="space-y-5">
      <header className="mx-auto max-w-[1080px] space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/units"
            className="inline-flex min-h-12 items-center text-base font-semibold text-link underline"
          >
            الوحدات
          </Link>
          <span aria-hidden="true" className="text-muted">
            /
          </span>
          <Link
            className="inline-flex min-h-12 items-center text-link underline"
            to="/units/$unitId"
            params={{ unitId }}
            search={{ tab: 'overview' }}
          >
            مسار الوحدة
          </Link>
        </div>
        <h1 className="text-[26px] leading-9">{unitTitle}</h1>
        {tab === 'overview' && officialUnitNumbers.length > 0 ? (
          <p className="text-[15px] text-muted">
            الوحدات الوزارية: {officialUnitNumbers.join('، ')}
          </p>
        ) : null}
      </header>

      {saveError ? (
        <Alert tone="warning">تعذّر حفظ التقدّم. تحقّق من اتصالك وحاول مجددًا.</Alert>
      ) : null}
      <nav aria-label="أنشطة الوحدة" className="segments is-unit mx-auto max-w-[720px]">
        {TABS.map((item) => (
          <Link
            key={item.value}
            to="/units/$unitId"
            params={{ unitId }}
            search={{ tab: item.value }}
            aria-current={tab === item.value ? 'page' : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {'path' in payload ? <UnitPath path={payload.path} /> : null}

      {tab === 'lesson' && 'blocks' in payload ? (
        <LessonReader
          key={`${unitId}:${item}`}
          data={{
            unitId,
            scope: payload.scope,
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
            lastItemId:
              item ??
              payload.progress.lastItemId ??
              (payload.progress.completedSectionIds.length ? null : 'book-intro'),
          }}
          completing={completing}
          onCompleteReading={handleCompleteReading}
          onCompleteSection={handleCompleteSection}
          onTouchSection={touch}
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
          key={`${unitId}:${item}`}
          scope={payload.scope}
          initialId={item ?? payload.lastItemId}
          unitId={unitId}
          items={payload.items}
          stats={payload.stats}
          onActiveItemChange={touch}
        />
      ) : null}

      {tab === 'exam' && 'questions' in payload ? (
        <ExamRunner
          key={`${unitId}:${item}`}
          scope={payload.scope}
          initialId={item ?? payload.lastItemId}
          questions={payload.questions}
          attempts={payload.attempts}
          onActiveItemChange={touch}
        />
      ) : null}

      <div className="border-t-2 border-border pt-4">
        {tab !== 'overview' ? (
          <ReportDialog unitId={unitId} tab={tab} itemId={activeItemId} />
        ) : null}
      </div>
    </div>
  )
}

function LockedUnit({ unitId, title }: { unitId: string; title: string }) {
  return (
    <div className="mx-auto max-w-[620px] space-y-4 py-8">
      <EmptyState
        title={title}
        description="هذه الوحدة من وحدات اشتراك موسم البكالوريا. فعّل الاشتراك لتفتح الدرس والمراجعة والتدريب وأسئلة التحضير للبكالوريا."
        action={
          <Link
            to="/account/subscription"
            className="inline-flex h-[52px] items-center gap-2 rounded-control border-2 border-text bg-primary px-6 text-[17px] font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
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
