import { useState } from 'react'
import { Alert, Badge, Card, EmptyState, SectionTitle } from '#/components/ui/primitives'
import { type ReviewCard, useCardReview } from '#/features/learning/hooks/use-card-review'
import type { MindmapNodeView } from '#/features/learning/server/review.fns'
import { formatArabicDateTime } from '#/lib/dates'
import { RATING_LABELS } from '#/lib/fsrs/labels'

type Mindmap = { title: string; rootTitle: string; nodes: MindmapNodeView[] } | null

export function ReviewPanel({
  mindmap,
  memorization,
  flashcards,
  counts,
}: {
  mindmap: Mindmap
  memorization: { id: string; body: string }[]
  flashcards: ReviewCard[]
  counts: {
    due: number
    fresh: number
    newBudget: number
    total: number
    nextDueAt: string | null
  }
}) {
  return (
    <div className="mx-auto max-w-[720px] space-y-7">
      {mindmap ? <MindmapView mindmap={mindmap} /> : null}

      {memorization.length > 0 ? (
        <section>
          <SectionTitle title="ملخص الحفظ" hint="نقاط موجزة تُستحضر قبل البطاقات." />
          <ol className="space-y-2">
            {memorization.map((item, index) => (
              <li key={item.id} className="rounded-[12px] border border-border p-4">
                <span className="tabular text-[15px] font-semibold text-secondary">
                  {index + 1}
                </span>
                <p className="mt-1 text-[18px] leading-8">{item.body}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section>
        <SectionTitle
          title="بطاقات المراجعة"
          hint={`إجمالي الوحدة: ${counts.total} — مستحقة الآن: ${counts.due} — حصة الجديدة اليوم: ${counts.newBudget}`}
        />
        <FlashcardDeck cards={flashcards} totalCards={counts.total} nextDueAt={counts.nextDueAt} />
      </section>
    </div>
  )
}

function MindmapView({ mindmap }: { mindmap: NonNullable<Mindmap> }) {
  const roots = mindmap.nodes.filter((node) => !node.parentId)
  const childrenOf = (id: string) => mindmap.nodes.filter((node) => node.parentId === id)
  const [openIds, setOpenIds] = useState<Set<string>>(new Set(roots.map((node) => node.id)))

  function toggle(id: string) {
    setOpenIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section>
      <SectionTitle title={mindmap.title} hint="خريطة ذهنية تفاعلية — افتح الفروع للمراجعة." />
      <Card className="bg-surface-soft">
        <p className="text-center font-heading text-[20px] font-extrabold text-primary">
          {mindmap.rootTitle}
        </p>
        <ul className="mt-4 space-y-2">
          {roots.map((node) => (
            <MindmapBranch
              key={node.id}
              node={node}
              depth={0}
              openIds={openIds}
              onToggle={toggle}
              childrenOf={childrenOf}
            />
          ))}
        </ul>
        {roots.length === 0 ? (
          <p className="text-center text-[16px] text-muted">لم تُضف فروع لهذه الخريطة بعد.</p>
        ) : null}
      </Card>
    </section>
  )
}

function MindmapBranch({
  node,
  depth,
  openIds,
  onToggle,
  childrenOf,
}: {
  node: MindmapNodeView
  depth: number
  openIds: Set<string>
  onToggle: (id: string) => void
  childrenOf: (id: string) => MindmapNodeView[]
}) {
  const children = childrenOf(node.id)
  const open = openIds.has(node.id)

  return (
    <li>
      <button
        type="button"
        onClick={() => (children.length > 0 ? onToggle(node.id) : undefined)}
        aria-expanded={children.length > 0 ? open : undefined}
        className={`flex min-h-12 w-full items-start gap-2 rounded-[8px] border border-border bg-canvas px-3 py-2 text-start ${
          children.length > 0 ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{ marginInlineStart: depth === 0 ? 0 : 12 }}
      >
        <span aria-hidden="true" className="mt-1 text-[15px] text-muted">
          {children.length > 0 ? (open ? '−' : '+') : '•'}
        </span>
        <span className="text-[17px] leading-7 font-medium">{node.title}</span>
      </button>
      {open && children.length > 0 ? (
        <ul className="mt-2 space-y-2 border-s-2 border-border ps-2">
          {children.map((child) => (
            <MindmapBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              openIds={openIds}
              onToggle={onToggle}
              childrenOf={childrenOf}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function FlashcardDeck({
  cards,
  totalCards,
  nextDueAt,
}: {
  cards: ReviewCard[]
  totalCards: number
  nextDueAt: string | null
}) {
  const review = useCardReview(cards)

  if (!review.current) {
    return (
      <EmptyState
        title={review.reviewedCount > 0 ? 'أنهيت جلسة اليوم' : 'لا توجد بطاقات مستحقة الآن'}
        description={
          review.reviewedCount > 0
            ? `راجعت ${review.reviewedCount} بطاقة. عُد في الموعد المجدول أو انتقل إلى التدريب.`
            : totalCards > 0
              ? nextDueAt
                ? `كل بطاقاتك المجدولة في هذه الوحدة راجعتها مسبقاً. الموعد القادم: ${formatArabicDateTime(nextDueAt)}.`
                : 'اكتملت حصة البطاقات الجديدة لهذا اليوم. عُد غداً للمتابعة.'
              : 'لم تُنشر بطاقات لهذه الوحدة بعد.'
        }
      />
    )
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge tone={review.current.isNew ? 'info' : 'warning'}>
          {review.current.isNew ? 'بطاقة جديدة' : 'مستحقة'}
        </Badge>
        <span className="text-[15px] text-muted tabular">متبقي {review.remaining}</span>
      </div>

      <div className="min-h-[120px] rounded-[12px] bg-surface-soft p-4">
        <p className="text-[15px] font-semibold text-secondary">السؤال</p>
        <p className="lesson-prose mt-1 text-[19px]">{review.current.front}</p>
      </div>

      {review.revealed ? (
        <div className="rounded-[12px] border border-border p-4">
          <p className="text-[15px] font-semibold text-secondary">الإجابة</p>
          <p className="lesson-prose mt-1 text-[19px]">{review.current.back}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void review.reveal()}
          className="inline-flex h-[52px] w-full items-center justify-center rounded-[8px] bg-secondary px-5 text-[17px] font-semibold text-white"
        >
          أظهر الإجابة
        </button>
      )}

      {review.revealed ? (
        <div>
          <p className="mb-2 text-[16px] text-muted">كيف كان استرجاعك؟ الجدولة تُحسب على الخادم.</p>
          <div className="grid grid-cols-2 gap-2">
            {RATING_LABELS.map((rating) => (
              <button
                key={rating.value}
                type="button"
                disabled={review.submitting}
                onClick={() => void review.rate(rating.value)}
                className="flex min-h-[56px] flex-col items-center justify-center rounded-[8px] border-2 border-control-border px-2 py-2 text-[17px] font-semibold text-text disabled:opacity-60"
              >
                {rating.label}
                <span className="text-[15px] font-normal text-muted">{rating.hint}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {review.error ? <Alert tone="danger">{review.error}</Alert> : null}
    </Card>
  )
}
