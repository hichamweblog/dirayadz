import { useState } from 'react'
import { Badge, Button, Card, SectionTitle } from '#/components/ui/primitives'
import { BookSegments } from '#/features/learning/components/lesson/BookSegments'

export function MemorizationDeck({ items }: { items: { id: string; body: string }[] }) {
  const [recallMode, setRecallMode] = useState(false)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set())

  if (items.length === 0) return null

  function toggleRecallMode() {
    setRecallMode((prev) => !prev)
    setRevealedIds(new Set())
  }

  function toggleItem(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section aria-label="ملخص الحفظ" className="space-y-4">
      <SectionTitle
        title="ملخص الحفظ"
        hint="ملخص مركّز ومنسّق للمراجعة السريعة قبل التثبيت ببطاقات الاسترجاع."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{items.length} فقرات</Badge>
            <Button
              size="sm"
              tone={recallMode ? 'primary' : 'secondary'}
              onClick={toggleRecallMode}
            >
              {recallMode ? 'إظهار كل الملخص' : 'تغطية للتسميع الذاتي'}
            </Button>
          </div>
        }
      />

      <ol className="space-y-3.5">
        {items.map((item, index) => {
          const isHidden = recallMode && !revealedIds.has(item.id)
          const firstLine = item.body.split('\n')[0]?.trim() ?? ''
          return (
            <li key={item.id}>
              <Card className="overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-surface-soft px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control border-2 border-text bg-primary text-[14px] font-extrabold text-on-primary tabular">
                      <bdi>{String(index + 1).padStart(2, '0')}</bdi>
                    </span>
                    <span className="line-clamp-1 text-[16px] font-bold text-primary">
                      {firstLine || `نقطة الحفظ ${index + 1}`}
                    </span>
                  </div>
                  {recallMode ? (
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="min-h-12 rounded-control border-2 border-text bg-surface px-3 text-base font-bold text-secondary shadow-hard-sm transition hover:bg-accent-yellow"
                    >
                      {isHidden ? 'اكشف للمراجعة' : 'أخفِ مجدداً'}
                    </button>
                  ) : null}
                </div>

                {isHidden ? (
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="flex min-h-24 w-full flex-col items-center justify-center gap-1 bg-surface-soft px-4 py-5 text-center transition hover:bg-surface-tint"
                  >
                    <span className="text-[16px] font-bold text-primary">
                      حاول استحضار المحتوى غيباً أولاً
                    </span>
                    <span className="text-base text-muted">
                      اضغط هنا لكشف فقرة الحفظ ومقارنة إجابتك
                    </span>
                  </button>
                ) : (
                  <div className="p-4 sm:p-5">
                    <BookSegments body={item.body} />
                  </div>
                )}
              </Card>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
