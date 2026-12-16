import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { CheckIcon, LockIcon } from '#/components/layout/icons'
import { Alert, Button, Card, EmptyState } from '#/components/ui/primitives'
import { UnitAbilityCard } from '#/features/learning/components/AbilityProfile'
import { ExamSession } from '#/features/learning/components/ExamSession'
import { LessonReader } from '#/features/learning/components/LessonReader'
import { PracticeSession } from '#/features/learning/components/PracticeSession'
import { ReportDialog } from '#/features/learning/components/ReportDialog'
import { ReviewPanel } from '#/features/learning/components/ReviewPanel'
import { UnitCelebrationCard } from '#/features/learning/components/UnitCelebrationCard'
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
  const { item, section } = Route.useSearch()
  const navigate = useNavigate()
  const [saveError, setSaveError] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [readingCompletedState, setReadingCompletedState] = useState<{
    unitId: string
    at: string
  } | null>(null)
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
  const pillarProgress = 'pillarProgress' in payload ? payload.pillarProgress : null
  const nextUnit = 'nextUnit' in payload ? payload.nextUnit : null

  const optimisticCompletedAt =
    readingCompletedState && readingCompletedState.unitId === unitId
      ? readingCompletedState.at
      : null
  const readingValue =
    tab === 'lesson' && 'progress' in payload
      ? (optimisticCompletedAt ?? payload.progress.readingCompletedAt)
      : null

  async function handleCompleteReading() {
    setCompleting(true)
    try {
      const response = await completeReadingFn({ data: { unitId } })
      setSaveError(!response.ok)
      if (response.ok) {
        setReadingCompletedState({ unitId, at: response.data.completedAt })
        await navigate({
          to: '/units/$unitId',
          params: { unitId },
          search: { tab: 'review' },
        })
      }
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

  const completionPct = pillarProgress?.overallCompletionPct ?? 0

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-20 -mx-4 border-b-2 border-border bg-canvas/95 px-4 py-2.5 backdrop-blur-sm sm:mx-0 sm:rounded-b-card sm:px-2">
        <header className="mx-auto max-w-[1080px] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                to="/units"
                className="inline-flex min-h-12 shrink-0 items-center rounded-control border-2 border-border bg-surface px-3 text-[15px] font-bold text-link hover:border-text hover:bg-surface-soft"
              >
                → الوحدات
              </Link>
              <Link
                to="/units/$unitId"
                params={{ unitId }}
                search={{ tab: 'overview' }}
                className="min-w-0 truncate font-heading text-[18px] font-extrabold text-text hover:text-primary sm:text-[22px]"
              >
                {unitTitle}
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-bold text-muted tabular">
                إنجاز الأقسام: {completionPct}%
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="نسبة إنجاز أقسام الوحدة الأربعة"
            aria-valuenow={completionPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full border-2 border-text bg-surface-tint"
          >
            <div
              className="h-full bg-primary transition-[width] duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>

          <nav aria-label="أنشطة الوحدة" className="segments is-unit mx-auto max-w-[780px]">
            {TABS.map((item) => {
              const isDone = pillarProgress?.pillars[item.value]?.completed ?? false
              const isCurrent = tab === item.value
              return (
                <Link
                  key={item.value}
                  to="/units/$unitId"
                  params={{ unitId }}
                  search={{ tab: item.value }}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  <span>{item.label}</span>
                  {isDone ? (
                    <CheckIcon
                      aria-label="مكتمل"
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isCurrent ? 'text-on-primary' : 'text-success'
                      }`}
                    />
                  ) : null}
                </Link>
              )
            })}
          </nav>
        </header>
      </div>

      {tab === 'overview' && officialUnitNumbers.length > 0 ? (
        <p className="mx-auto max-w-[1080px] text-[15px] text-muted">
          الوحدات الوزارية: {officialUnitNumbers.join('، ')}
        </p>
      ) : null}

      {saveError ? (
        <Alert tone="warning">تعذّر حفظ التقدّم. تحقّق من اتصالك وحاول مجددًا.</Alert>
      ) : null}

      {pillarProgress?.isUnitCompleted && tab === 'overview' ? (
        <UnitCelebrationCard unitTitle={unitTitle} progress={pillarProgress} nextUnit={nextUnit} />
      ) : null}

      {'path' in payload ? <UnitPath path={payload.path} /> : null}
      {tab === 'overview' ? <UnitAbilityCard unitId={unitId} /> : null}

      {tab === 'lesson' && 'blocks' in payload ? (
        <LessonReader
          key={`${unitId}:${item}`}
          data={{
            unitId,
            scope: payload.scope,
            unitTitle: payload.unitTitle,
            officialUnitNumbers: payload.officialUnitNumbers,
            objective: payload.unit.objective ?? null,
            videoUrl: payload.unit.videoUrl ?? null,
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
          summaryTables={payload.summaryTables}
          unitFlashcards={payload.unitFlashcards ?? payload.flashcards}
          flashcards={payload.flashcards}
          resumeCardId={'resumeCardId' in payload ? payload.resumeCardId : null}
          onCardFocus={(cardId) => touch(cardId)}
          counts={payload.counts}
        />
      ) : null}

      {tab === 'practice' && 'mode' in payload ? (
        <PracticeSession
          key={`${unitId}:${section ?? ''}`}
          unitId={unitId}
          sectionId={section ?? null}
          initialSummary={'summary' in payload ? payload.summary : undefined}
          onActiveItemChange={touch}
        />
      ) : null}

      {tab === 'exam' && 'mode' in payload ? (
        <ExamSession
          key={`${unitId}:${section ?? ''}`}
          unitId={unitId}
          sectionId={section ?? null}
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
        description="هذه الوحدة متاحة ضمن اشتراك السنة الدراسية. فعّل الاشتراك لتفتح الدرس والمراجعة والتدريب وأسئلة التحضير للبكالوريا."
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
