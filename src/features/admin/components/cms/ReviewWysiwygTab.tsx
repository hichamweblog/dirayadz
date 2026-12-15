import { useEffect, useRef, useState } from 'react'
import { Button, Card, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { STATUS_LABELS, STATUS_TONES, sortCmsRows } from '#/features/admin/logic/wysiwyg'
import { FlashcardStage } from '#/features/learning/components/FlashcardStage'
import { BookSegments } from '#/features/learning/components/lesson/BookSegments'
import { FlashcardInlineEditor } from './FlashcardInlineEditor'
import { blank, type CmsRow, type FormState, fromRow } from './form-state'
import { InlineTextBlockEditor } from './LessonWysiwygItem'
import { ReviewMindmapEditor } from './ReviewMindmapEditor'

export function ReviewWysiwygTab({
  unitTitle,
  sections,
  mindmap,
  mindmapNodes,
  memorization,
  flashcards,
  busy,
  focusTarget,
  onSaveMeta,
  onSave,
  onDelete,
}: {
  unitTitle: string
  sections: CmsRow[]
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  memorization: CmsRow[]
  flashcards: CmsRow[]
  busy: boolean
  focusTarget: { entity: CmsEntity; itemId: string } | null
  onSaveMeta: (data: {
    title: string
    rootTitle: string
    mapType: string | null
  }) => Promise<boolean>
  onSave: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
  onDelete: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const sortedCards = sortCmsRows(flashcards)
  const sortedMem = sortCmsRows(memorization)

  const [cardIndex, setCardIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [editingCardId, setEditingCardId] = useState<string | null | undefined>(undefined)
  const [editingMemId, setEditingMemId] = useState<string | null>(null)
  const appliedFocusRef = useRef<string | null>(null)

  useEffect(() => {
    if (!focusTarget) {
      appliedFocusRef.current = null
      return
    }
    const token = `${focusTarget.entity}:${focusTarget.itemId}`
    if (appliedFocusRef.current === token) return
    if (focusTarget.entity === 'flashcard') {
      const idx = sortedCards.findIndex((c) => String(c.id) === focusTarget.itemId)
      if (idx >= 0) {
        appliedFocusRef.current = token
        setCardIndex(idx)
        const row = sortedCards[idx]
        if (row) {
          setEditingCardId(String(row.id))
        }
      }
    }
  }, [focusTarget, sortedCards])

  const safeCardIdx = Math.min(cardIndex, Math.max(sortedCards.length - 1, 0))
  const currentCard = sortedCards[safeCardIdx]
  const editingCardRow =
    typeof editingCardId === 'string'
      ? sortedCards.find((c) => String(c.id) === editingCardId)
      : undefined
  const initialCardValues = editingCardRow
    ? fromRow('flashcard', editingCardRow, [], undefined, [], [])
    : blank('flashcard', null, sortedCards.length)

  return (
    <div className="mx-auto max-w-[780px] space-y-8">
      <ReviewMindmapEditor
        unitTitle={unitTitle}
        mindmap={mindmap}
        mindmapNodes={mindmapNodes}
        busy={busy}
        focusNodeId={focusTarget?.entity === 'mindmap' ? focusTarget.itemId : null}
        onSaveMeta={onSaveMeta}
        onSaveNode={onSave}
        onDeleteNode={onDelete}
      />

      {sortedMem.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle title="ملخص الحفظ" hint="نقاط موجزة تُستحضر قبل البطاقات." />
          <ol className="space-y-2.5">
            {sortedMem.map((item, idx) => {
              const id = String(item.id)
              if (editingMemId === id) {
                return (
                  <li key={id}>
                    <InlineTextBlockEditor
                      entity="memorization"
                      editingId={id}
                      initialValues={fromRow('memorization', item, [], undefined, [], [])}
                      sections={sections}
                      busy={busy}
                      onSave={async (vals) => {
                        if (await onSave('memorization', id, vals)) setEditingMemId(null)
                      }}
                      onDelete={async () => {
                        if (await onDelete('memorization', id)) setEditingMemId(null)
                      }}
                      onCancel={() => setEditingMemId(null)}
                    />
                  </li>
                )
              }
              return (
                <li key={id} className="rounded-card border-2 border-border bg-surface p-4">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="tabular text-[15px] font-semibold text-secondary">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingMemId(id)}
                      className="min-h-8 rounded-control border-2 border-border px-2.5 text-[13px] font-semibold text-primary hover:bg-surface-soft"
                    >
                      تعديل
                    </button>
                  </div>
                  <BookSegments body={String(item.body ?? '')} />
                </li>
              )
            })}
          </ol>
        </section>
      ) : null}

      <section className="space-y-4">
        <SectionTitle
          title="بطاقات المراجعة"
          hint={`إجمالي البطاقات: ${sortedCards.length} — عاين البطاقة واقلبها أو عدّلها مباشرة.`}
          action={
            <Button size="sm" tone="secondary" onClick={() => setEditingCardId(null)}>
              + بطاقة جديدة
            </Button>
          }
        />

        {editingCardId !== undefined ? (
          <FlashcardInlineEditor
            key={editingCardId ?? 'new'}
            editingId={editingCardId}
            initialValues={initialCardValues}
            busy={busy}
            onSave={async (vals) => {
              const savedId = await onSave('flashcard', editingCardId ?? null, vals)
              if (savedId) setEditingCardId(undefined)
            }}
            onDelete={
              editingCardId
                ? async () => {
                    if (await onDelete('flashcard', editingCardId)) setEditingCardId(undefined)
                  }
                : undefined
            }
            onCancel={() => setEditingCardId(undefined)}
          />
        ) : currentCard ? (
          <FlashcardStage
            front={String(currentCard.front ?? '')}
            back={String(currentCard.back ?? '')}
            flipped={flipped}
            onToggleFlip={() => setFlipped((prev) => !prev)}
            badge={{
              label: STATUS_LABELS[String(currentCard.status)] ?? String(currentCard.status),
              tone: STATUS_TONES[String(currentCard.status)] ?? 'neutral',
            }}
            secondaryBadge={currentCard.card_type ? String(currentCard.card_type) : null}
            counterText={`${safeCardIdx + 1} / ${sortedCards.length}`}
            enableSpaceShortcut={false}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() => setEditingCardId(String(currentCard.id))}
                >
                  تعديل البطاقة مباشرة
                </Button>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    tone="ghost"
                    disabled={safeCardIdx === 0}
                    onClick={() => {
                      setCardIndex(safeCardIdx - 1)
                      setFlipped(false)
                    }}
                  >
                    السابقة
                  </Button>
                  <Button
                    size="sm"
                    tone="ghost"
                    disabled={safeCardIdx >= sortedCards.length - 1}
                    onClick={() => {
                      setCardIndex(safeCardIdx + 1)
                      setFlipped(false)
                    }}
                  >
                    التالية
                  </Button>
                </div>
              </div>
            }
          />
        ) : (
          <Card>
            <p className="text-[16px] text-muted">لا توجد بطاقات مراجعة في هذه الوحدة بعد.</p>
          </Card>
        )}

        {sortedCards.length > 1 ? (
          <nav aria-label="بطاقات الوحدة" className="flex flex-wrap gap-1.5">
            {sortedCards.map((card, idx) => (
              <button
                key={String(card.id)}
                type="button"
                onClick={() => {
                  setEditingCardId(undefined)
                  setCardIndex(idx)
                  setFlipped(false)
                }}
                className={`inline-flex h-10 min-w-10 items-center justify-center rounded-control border-2 px-2.5 text-[14px] font-bold tabular ${
                  idx === safeCardIdx
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-surface text-text hover:bg-surface-soft'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </nav>
        ) : null}
      </section>
    </div>
  )
}
