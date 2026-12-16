import { Link } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Button, EmptyState } from '#/components/ui/primitives'
import {
  type BuildBookElementsInput,
  buildBookElements,
  pickInitialElementIndex,
} from '../logic/lesson-elements'
import { Chapter } from './lesson/Chapter'
import { LessonElementStepper } from './lesson/LessonElementStepper'
import { LessonVideoCard } from './lesson/LessonVideoCard'
import { ThumbZoneBar } from './ThumbZoneBar'

export type LessonData = BuildBookElementsInput & {
  unitId: string
  unitTitle: string
  scope: string
  officialUnitNumbers: number[]
  objective: string | null
  videoUrl?: string | null
  readingCompletedAt: string | null
  completedSectionIds: string[]
  lastItemId: string | null
}

type Props = {
  data: LessonData
  onCompleteReading: () => Promise<void>
  onCompleteSection: (id: string) => Promise<boolean>
  onTouchSection: (id: string) => void
  completing: boolean
  isPreview?: boolean
}

export function LessonReader({
  data,
  onCompleteReading,
  onCompleteSection,
  onTouchSection,
  completing,
  isPreview = false,
}: Props) {
  const elements = useMemo(() => buildBookElements(data), [data])
  const [completed, setCompleted] = useState(data.completedSectionIds)
  const [saving, setSaving] = useState(false)
  const [index, setIndex] = useState(() =>
    pickInitialElementIndex(elements, completed, data.readingCompletedAt, data.lastItemId),
  )
  const current = elements[index]

  useEffect(() => {
    if (current?.id) onTouchSection(current.id)
  }, [current?.id, onTouchSection])

  if (!current) {
    return (
      <EmptyState
        title="لا يوجد محتوى منشور لهذا الدرس"
        description="لم تُنشر عناصر الدرس بعد لهذه الوحدة."
      />
    )
  }

  const steps = elements.map((e) => ({
    id: e.id,
    title: e.title,
    isDone: e.kind === 'synthesis' ? Boolean(data.readingCompletedAt) : completed.includes(e.id),
  }))
  const next = elements[index + 1]
  const practiceId = data.sections.find((s) => s.id === current.sectionId)?.practiceId
  const busy = saving || completing

  function select(i: number) {
    setIndex(i)
    if (typeof document !== 'undefined') {
      requestAnimationFrame(() => {
        const heading = document.getElementById('chapter-title')
        heading?.focus({ preventScroll: true })
        heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
      })
    }
  }

  async function advance() {
    if (busy || !current) return
    setSaving(true)
    try {
      if (!steps[index]?.isDone && current.kind !== 'synthesis') {
        if (current.sectionId && !(await onCompleteSection(current.sectionId))) return
        setCompleted((prev) => [...prev, current.id])
      }
      if (next) select(index + 1)
      else if (!data.readingCompletedAt) await onCompleteReading()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="@container mx-auto max-w-[1080px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border-2 border-border bg-surface-soft px-4 py-3">
        <div>
          <p className="font-heading text-lg font-extrabold text-primary">
            1. افهم — الشرح المفصل والمنهجية
          </p>
          <p className="text-[15px] text-muted">
            جميع العناصر المقررة مشروحة بالتفصيل مع إبراز قواعد الإجابة والشواهد الشرعية.
          </p>
        </div>
        {data.readingCompletedAt ? (
          <span className="rounded-full border-2 border-success bg-success-soft px-3 py-1 text-[15px] font-bold text-success">
            أتممت قراءة الدرس
          </span>
        ) : null}
      </div>

      <LessonVideoCard videoUrl={data.videoUrl} unitTitle={data.unitTitle} />

      <div className="mx-auto grid max-w-reader items-start gap-5 @4xl:max-w-[1080px] @4xl:grid-cols-[minmax(14rem,1fr)_minmax(0,720px)] @4xl:gap-10">
        <LessonElementStepper
          unitTitle={data.unitTitle}
          officialUnitNumbers={data.officialUnitNumbers}
          objective={data.objective}
          steps={steps}
          activeIndex={index}
          onSelectStep={select}
          disabled={busy}
        />
        <div className="min-w-0">
          <Chapter
            key={current.id}
            current={current}
            scope={data.scope}
            done={steps[index]?.isDone ?? false}
          />
          <footer className="mt-8 space-y-3 border-t-2 border-border pt-6">
            {!isPreview && (next || !data.readingCompletedAt) ? (
              <ThumbZoneBar>
                <Button disabled={busy} onClick={() => void advance()} className="w-full">
                  {busy
                    ? 'جارٍ تسجيل القراءة…'
                    : next
                      ? steps[index]?.isDone
                        ? 'العنصر التالي ←'
                        : 'فهمت هذا المحور — انتقل إلى التالي ←'
                      : 'أتممت فهم الدرس ← انتقل إلى احفظ'}
                </Button>
              </ThumbZoneBar>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3 text-base font-semibold text-link">
              {index > 0 ? (
                <Button tone="ghost" disabled={busy} onClick={() => select(index - 1)}>
                  المحور السابق
                </Button>
              ) : (
                <span />
              )}
              {!isPreview ? (
                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    className="inline-flex min-h-12 items-center underline"
                    to="/units/$unitId"
                    params={{ unitId: data.unitId }}
                    search={{ tab: 'review' }}
                  >
                    2. انتقل إلى الحفظ والمراجعة
                  </Link>
                  <Link
                    className="inline-flex min-h-12 items-center underline"
                    to="/units/$unitId"
                    params={{ unitId: data.unitId }}
                    search={{ tab: 'practice', item: practiceId }}
                  >
                    {practiceId ? '3. تحقّق من فهم هذا المحور' : '3. تدريبات الوحدة'}
                  </Link>
                  <Link
                    className="inline-flex min-h-12 items-center underline"
                    to="/units/$unitId"
                    params={{ unitId: data.unitId }}
                    search={{ tab: 'exam' }}
                  >
                    4. أجب بمنهجية
                  </Link>
                </div>
              ) : null}
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}
