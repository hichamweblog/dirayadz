import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, Field, inputClass, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { STATUS_LABELS, STATUS_TONES, sortCmsRows } from '#/features/admin/logic/wysiwyg'
import {
  BookSegments,
  InlineFormattedText,
} from '#/features/learning/components/lesson/BookSegments'
import { blank, type CmsRow, type FormState, fromRow, text } from './form-state'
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
  const [cardValues, setCardValues] = useState<FormState>(() =>
    blank('flashcard', null, sortedCards.length),
  )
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
          setCardValues(fromRow('flashcard', row, [], undefined, [], []))
        }
      }
    }
  }, [focusTarget, sortedCards])

  const safeCardIdx = Math.min(cardIndex, Math.max(sortedCards.length - 1, 0))
  const currentCard = sortedCards[safeCardIdx]

  function openEditCard(card: CmsRow) {
    setEditingCardId(String(card.id))
    setCardValues(fromRow('flashcard', card, [], undefined, [], []))
  }

  function startNewCard() {
    setEditingCardId(null)
    setCardValues(blank('flashcard', null, sortedCards.length))
  }

  async function saveCard() {
    const targetId = editingCardId ?? null
    const savedId = await onSave('flashcard', targetId, cardValues)
    if (savedId) setEditingCardId(undefined)
  }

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
                <li key={id} className="rounded-[12px] border border-border bg-canvas p-4">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="tabular text-[15px] font-semibold text-secondary">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingMemId(id)}
                      className="min-h-8 rounded border border-border px-2.5 text-[13px] font-semibold text-primary hover:border-primary"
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
            <Button size="sm" tone="secondary" onClick={startNewCard}>
              + بطاقة جديدة
            </Button>
          }
        />

        {editingCardId !== undefined ? (
          <Card className="space-y-3 border-2 border-primary bg-canvas">
            <h3 className="text-[18px] font-bold text-primary">
              {editingCardId ? 'تعديل البطاقة مباشرة' : 'إضافة بطاقة جديدة'}
            </h3>
            <Field label="الوجه (السؤال)">
              <textarea
                rows={3}
                className={inputClass}
                value={text(cardValues, 'front')}
                onChange={(event) => setCardValues({ ...cardValues, front: event.target.value })}
              />
            </Field>
            <Field label="الظهر (الإجابة)">
              <textarea
                rows={4}
                className={inputClass}
                value={text(cardValues, 'back')}
                onChange={(event) => setCardValues({ ...cardValues, back: event.target.value })}
              />
            </Field>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="نوع البطاقة (اختياري)">
                <input
                  className={inputClass}
                  value={text(cardValues, 'cardType')}
                  onChange={(event) =>
                    setCardValues({ ...cardValues, cardType: event.target.value || null })
                  }
                />
              </Field>
              <Field label="الترتيب">
                <input
                  type="number"
                  className={inputClass}
                  value={Number(cardValues.position ?? 0)}
                  onChange={(event) =>
                    setCardValues({ ...cardValues, position: Number(event.target.value) })
                  }
                />
              </Field>
              <Field label="الحالة">
                <select
                  className={inputClass}
                  value={text(cardValues, 'status') || 'published'}
                  onChange={(event) => setCardValues({ ...cardValues, status: event.target.value })}
                >
                  <option value="published">منشورة</option>
                  <option value="draft">مسودة</option>
                  <option value="archived">مؤرشفة</option>
                </select>
              </Field>
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-1">
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => void saveCard()}>
                  {busy ? 'جارٍ الحفظ…' : 'حفظ البطاقة'}
                </Button>
                <Button size="sm" tone="ghost" onClick={() => setEditingCardId(undefined)}>
                  إلغاء
                </Button>
              </div>
              {editingCardId ? (
                <Button
                  size="sm"
                  tone="danger"
                  disabled={busy}
                  onClick={async () => {
                    if (await onDelete('flashcard', editingCardId)) setEditingCardId(undefined)
                  }}
                >
                  حذف البطاقة
                </Button>
              ) : null}
            </div>
          </Card>
        ) : currentCard ? (
          <Card className="space-y-4 border-2 border-primary/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone="info">
                  {safeCardIdx + 1} / {sortedCards.length}
                </Badge>
                <Badge tone={STATUS_TONES[String(currentCard.status)] ?? 'neutral'}>
                  {STATUS_LABELS[String(currentCard.status)] ?? String(currentCard.status)}
                </Badge>
                {currentCard.card_type ? <Badge>{String(currentCard.card_type)}</Badge> : null}
              </div>
              <Button size="sm" tone="secondary" onClick={() => openEditCard(currentCard)}>
                تعديل البطاقة مباشرة
              </Button>
            </div>

            <div className="rounded-[12px] bg-surface-soft p-4">
              <p className="text-[14px] font-bold text-secondary">الوجه (السؤال)</p>
              <p className="mt-1.5 text-[20px] leading-9 font-medium text-text">
                <InlineFormattedText text={String(currentCard.front ?? '')} />
              </p>
            </div>

            {flipped ? (
              <div className="rounded-[12px] border border-border bg-canvas p-4">
                <p className="text-[14px] font-bold text-primary">الظهر (الإجابة)</p>
                <p className="mt-1.5 whitespace-pre-line text-[18px] leading-8 text-text">
                  <InlineFormattedText text={String(currentCard.back ?? '')} />
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button size="sm" tone="ghost" onClick={() => setFlipped((v) => !v)}>
                {flipped ? 'إخفاء الإجابة' : 'إظهار الإجابة (معاينة القلب)'}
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
          </Card>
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
                className={`inline-flex h-10 min-w-10 items-center justify-center rounded-[8px] border px-2.5 text-[14px] font-bold tabular ${
                  idx === safeCardIdx
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-canvas text-text hover:bg-surface-soft'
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
