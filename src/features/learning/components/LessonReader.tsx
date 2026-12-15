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

type LessonData = BuildBookElementsInput & {
  unitId: string
  unitTitle: string
  scope: string
  officialUnitNumbers: number[]
  objective: string | null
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
}

export function LessonReader({
  data,
  onCompleteReading,
  onCompleteSection,
  onTouchSection,
  completing,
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
  if (!current)
    return (
      <EmptyState
        title="لا يوجد محتوى منشور لهذا الدرس"
        description="لم تُنشر عناصر الدرس بعد لهذه الوحدة."
      />
    )
  const steps = elements.map((e) => ({
    id: e.id,
    title: e.title,
    isDone: e.kind === 'synthesis' ? !!data.readingCompletedAt : completed.includes(e.id),
  }))
  const next = elements[index + 1]
  const practiceId = data.sections.find((s) => s.id === current.sectionId)?.practiceId
  const busy = saving || completing
  function select(i: number) {
    setIndex(i)
    requestAnimationFrame(() => {
      const heading = document.getElementById('chapter-title')
      heading?.focus({ preventScroll: true })
      heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
  }
  async function advance() {
    if (busy) return
    setSaving(true)
    try {
      if (!steps[index].isDone && current.kind !== 'synthesis') {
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
    <div className="mx-auto grid max-w-reader items-start gap-5 lg:max-w-[1080px] lg:grid-cols-[minmax(14rem,1fr)_minmax(0,720px)] lg:gap-12">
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
        <Chapter key={current.id} current={current} scope={data.scope} done={steps[index].isDone} />
        <footer className="mt-10 space-y-3 border-t-2 border-border pt-6">
          {(next || !data.readingCompletedAt) && (
            <Button disabled={busy} onClick={() => void advance()} className="w-full">
              {busy
                ? 'جارٍ تسجيل القراءة…'
                : next
                  ? steps[index].isDone
                    ? 'القسم التالي'
                    : 'أتممت القراءة — انتقل إلى التالي'
                  : 'أتممت قراءة الدرس'}
            </Button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 text-base font-semibold text-link">
            {index > 0 && (
              <Button tone="ghost" disabled={busy} onClick={() => select(index - 1)}>
                السابق
              </Button>
            )}
            <Link
              className="inline-flex min-h-12 items-center underline"
              to="/units/$unitId"
              params={{ unitId: data.unitId }}
              search={{ tab: 'practice', item: practiceId }}
            >
              {practiceId ? 'تحقّق من فهم هذا المحور' : 'تدريبات الوحدة'}
            </Link>
            <Link
              className="inline-flex min-h-12 items-center underline"
              to="/units/$unitId"
              params={{ unitId: data.unitId }}
              search={{ tab: 'exam' }}
            >
              تدرّب للبكالوريا
            </Link>
          </div>
        </footer>
      </div>
    </div>
  )
}
