import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CheckIcon } from '#/components/layout/icons'
import { Badge, Button, Card, EmptyState } from '#/components/ui/primitives'
import type { BookElement } from '#/features/learning/logic/lesson-elements'
import {
  buildBookElements,
  pickInitialElementIndex,
} from '#/features/learning/logic/lesson-elements'
import type {
  ContentTable,
  DistinctionTable,
  EnrichmentItem,
  LessonBlock,
  LessonSection,
  ReligiousText,
} from '#/features/learning/server/lesson.fns'
import { BookSegments, ScripturalSourceCard } from './lesson/BookSegments'
import { LessonElementStepper, type StepSummary } from './lesson/LessonElementStepper'
import { LessonContentTableCard, LessonDistinctionTableCard } from './lesson/LessonTablesSection'

type LessonData = {
  unitId: string
  unitTitle: string
  officialUnitNumbers: number[]
  objective: string | null
  sections: LessonSection[]
  blocks: LessonBlock[]
  memorization: { id: string; body: string; emphasis: { text: string }[] }[]
  tables: ContentTable[]
  distinctionTables: DistinctionTable[]
  texts: ReligiousText[]
  rules: EnrichmentItem[]
  benefits: EnrichmentItem[]
  readingCompletedAt: string | null
  completedSectionIds: string[]
  lastItemId: string | null
}

function isElementDone(
  element: BookElement,
  completedIds: string[],
  introChecked: boolean,
  readingCompletedAt: string | null,
): boolean {
  if (element.kind === 'intro') {
    return introChecked || completedIds.length > 0 || Boolean(readingCompletedAt)
  }
  if (element.kind === 'synthesis') {
    return Boolean(readingCompletedAt)
  }
  return element.sectionId ? completedIds.includes(element.sectionId) : false
}

export function LessonReader({
  data,
  onCompleteReading,
  onCompleteSection,
  onTouchSection,
  completing,
}: {
  data: LessonData
  onCompleteReading: () => void
  onCompleteSection: (sectionId: string) => Promise<void> | void
  onTouchSection: (sectionId: string) => void
  completing: boolean
}) {
  const elements = buildBookElements(data)
  const [completedIds, setCompletedIds] = useState<string[]>(data.completedSectionIds)
  const [introChecked, setIntroChecked] = useState(false)
  const [savingSection, setSavingSection] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(() =>
    pickInitialElementIndex(
      elements,
      data.completedSectionIds,
      data.readingCompletedAt,
      data.lastItemId,
    ),
  )

  const current = elements[activeIndex] ?? elements[0]

  useEffect(() => {
    if (current?.sectionId) {
      onTouchSection(current.sectionId)
    }
  }, [current?.sectionId, onTouchSection])

  if (!current) {
    return (
      <EmptyState
        title="لا يوجد محتوى منشور لهذا الدرس"
        description="لم تُنشر عناصر الدرس بعد لهذه الوحدة."
      />
    )
  }

  const steps: StepSummary[] = elements.map((element) => ({
    id: element.id,
    title: element.title,
    isDone: isElementDone(element, completedIds, introChecked, data.readingCompletedAt),
  }))

  const isCurrentDone = steps[activeIndex]?.isDone ?? false
  const hasNext = activeIndex < elements.length - 1
  const nextTitle = hasNext ? elements[activeIndex + 1]?.title : null

  function selectStep(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= elements.length) return
    setActiveIndex(nextIndex)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleCheckAndContinue() {
    if (!current) return
    if (current.kind === 'intro') {
      setIntroChecked(true)
      if (hasNext) selectStep(activeIndex + 1)
      return
    }
    if (current.kind === 'synthesis') {
      if (!data.readingCompletedAt) {
        await onCompleteReading()
      }
      return
    }
    if (current.sectionId && !completedIds.includes(current.sectionId) && !savingSection) {
      setSavingSection(current.sectionId)
      try {
        await onCompleteSection(current.sectionId)
        setCompletedIds((prev) =>
          current.sectionId && !prev.includes(current.sectionId)
            ? [...prev, current.sectionId]
            : prev,
        )
      } finally {
        setSavingSection(null)
      }
    }
    if (hasNext) {
      selectStep(activeIndex + 1)
    } else if (!data.readingCompletedAt) {
      await onCompleteReading()
    }
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      <LessonElementStepper
        unitTitle={data.unitTitle}
        objective={data.objective}
        officialUnitNumbers={data.officialUnitNumbers}
        steps={steps}
        activeIndex={activeIndex}
        onSelectStep={selectStep}
      />

      <Card className="space-y-5 border-2 border-primary/20 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="space-y-1">
            <Badge tone={current.kind === 'synthesis' ? 'success' : 'info'}>
              العنصر {activeIndex + 1} من {elements.length}
            </Badge>
            <h3 className="text-[22px] leading-9 text-primary">{current.title}</h3>
            {current.subtitle ? (
              <p className="text-[16px] leading-7 text-muted">{current.subtitle}</p>
            ) : null}
          </div>
          {isCurrentDone ? <Badge tone="success">تم الاستيعاب</Badge> : null}
        </div>

        <div className="space-y-4">
          {current.blocks.map((block, blockIndex) => (
            <BookSegments
              key={block.id}
              body={block.body}
              leadingHeadingToSkip={
                blockIndex === 0 && current.kind === 'section' ? current.title : null
              }
            />
          ))}

          {current.memorization.map((item) => (
            <div
              key={item.id}
              className="rounded-[12px] border border-primary/25 bg-surface-soft/55 p-4"
            >
              <BookSegments body={item.body} emphasis={item.emphasis} />
            </div>
          ))}

          {current.tables.map((table) => (
            <LessonContentTableCard key={table.id} table={table} />
          ))}

          {current.distinctionTables.map((table) => (
            <LessonDistinctionTableCard key={table.id} table={table} />
          ))}

          {current.rules.length > 0 ? (
            <div className="space-y-2.5 rounded-[12px] border border-border bg-surface-soft/60 p-4">
              <h4 className="text-[18px] font-bold text-primary">أحكام وفوائد مستنبطة</h4>
              <ul className="space-y-2">
                {current.rules.map((item) => (
                  <li key={item.id} className="text-[17px] leading-8 text-text">
                    <strong className="font-bold text-primary">{item.title}: </strong>
                    {item.body}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {current.benefits.length > 0 ? (
            <div className="space-y-2.5 rounded-[12px] border border-border bg-success-soft/50 p-4">
              <h4 className="text-[18px] font-bold text-success">فوائد وإضاءات منهجية</h4>
              <ul className="space-y-2">
                {current.benefits.map((item) => (
                  <li key={item.id} className="text-[17px] leading-8 text-text">
                    <strong className="font-bold text-success">{item.title}: </strong>
                    {item.body}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {current.texts.length > 0 ? (
            <details className="rounded-[12px] border border-border bg-surface-soft/50 p-4">
              <summary className="cursor-pointer text-[17px] font-bold text-primary">
                النصوص والشواهد الشرعية المعتمدة في الوحدة ({current.texts.length})
              </summary>
              <div className="mt-4 space-y-3">
                {current.texts.map((item) => (
                  <ScripturalSourceCard key={item.id} source={item} />
                ))}
              </div>
            </details>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <Button
            tone={isCurrentDone ? 'secondary' : 'primary'}
            className="w-full"
            disabled={savingSection !== null || completing}
            onClick={() => void handleCheckAndContinue()}
          >
            <CheckIcon className="h-5 w-5" />
            <span>
              {current.kind === 'synthesis'
                ? data.readingCompletedAt
                  ? 'اكتملت دراسة عناصر الدرس'
                  : completing
                    ? 'جاري تسجيل الإتمام...'
                    : 'أتممت قراءة الدرس وفهمت عناصره'
                : hasNext
                  ? isCurrentDone
                    ? `انتقل إلى العنصر التالي: ${nextTitle}`
                    : `فهمت هذا العنصر — انتقل إلى التالي`
                  : isCurrentDone
                    ? 'تم التحقق من هذا العنصر'
                    : 'فهمت هذا العنصر'}
            </span>
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              size="sm"
              tone="ghost"
              disabled={activeIndex === 0}
              onClick={() => selectStep(activeIndex - 1)}
            >
              العنصر السابق
            </Button>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/units/$unitId"
                params={{ unitId: data.unitId }}
                search={{ tab: 'practice' }}
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-border px-3 text-[15px] font-semibold text-primary hover:bg-surface-soft"
              >
                انتقل إلى التدريب
              </Link>
              <Link
                to="/units/$unitId"
                params={{ unitId: data.unitId }}
                search={{ tab: 'exam' }}
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-border px-3 text-[15px] font-semibold text-secondary hover:bg-surface-soft"
              >
                انتقل إلى الامتحان
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
