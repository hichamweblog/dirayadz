import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, SectionTitle } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { STATUS_LABELS, STATUS_TONES, sortCmsRows } from '#/features/admin/logic/wysiwyg'
import { FlashcardStage } from '#/features/learning/components/FlashcardStage'
import { BookSegments } from '#/features/learning/components/lesson/BookSegments'
import { FlashcardInlineEditor } from './FlashcardInlineEditor'
import { blank, type CmsRow, type FormState, fromRow } from './form-state'
import { ItemVisibilityActions, type VisibilityToggleFn } from './ItemVisibilityActions'
import { InlineTextBlockEditor } from './LessonWysiwygItem'
import { ReviewMindmapEditor } from './ReviewMindmapEditor'

type EditorReviewTab = 'summary' | 'mindmap' | 'flashcards'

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
  onToggleVisibility,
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
  onToggleVisibility?: VisibilityToggleFn
  onDelete: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const sortedCards = sortCmsRows(flashcards)
  const sortedMem = sortCmsRows(memorization)

  const [subTab, setSubTab] = useState<EditorReviewTab>(() => {
    if (focusTarget?.entity === 'mindmap') return 'mindmap'
    if (focusTarget?.entity === 'flashcard') return 'flashcards'
    return 'summary'
  })
  const [cardIndex, setCardIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [editingCardId, setEditingCardId] = useState<string | null | undefined>(undefined)
  const [editingMemId, setEditingMemId] = useState<string | null | undefined>(undefined)
  const appliedFocusRef = useRef<string | null>(null)

  useEffect(() => {
    if (!focusTarget) {
      appliedFocusRef.current = null
      return
    }
    const token = `${focusTarget.entity}:${focusTarget.itemId}`
    if (appliedFocusRef.current === token) return
    if (focusTarget.entity === 'memorization') {
      appliedFocusRef.current = token
      setSubTab('summary')
      setEditingMemId(focusTarget.itemId)
    } else if (focusTarget.entity === 'mindmap') {
      appliedFocusRef.current = token
      setSubTab('mindmap')
    } else if (focusTarget.entity === 'flashcard') {
      const idx = sortedCards.findIndex((c) => String(c.id) === focusTarget.itemId)
      if (idx >= 0) {
        appliedFocusRef.current = token
        setSubTab('flashcards')
        setCardIndex(idx)
        const row = sortedCards[idx]
        if (row) setEditingCardId(String(row.id))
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
    <div className="mx-auto max-w-[920px] space-y-5">
      <div
        role="tablist"
        aria-label="أقسام تحرير ركن احفظ"
        className="flex flex-wrap gap-2 rounded-card border-2 border-border bg-surface-soft p-3"
      >
        {(
          [
            { id: 'summary', label: `1. الملخص المفاهيمي للحفظ (${sortedMem.length})` },
            { id: 'mindmap', label: `2. الخريطة الذهنية التفاعلية (${mindmapNodes.length})` },
            { id: 'flashcards', label: `3. بطاقات المراجعة (${sortedCards.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`min-h-12 rounded-control border-2 px-4 py-2 text-[16px] font-bold transition ${
              subTab === tab.id
                ? 'border-text bg-primary text-on-primary shadow-hard-sm'
                : 'border-border bg-surface text-text hover:bg-surface-tint'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'summary' ? (
        <section className="space-y-4">
          <SectionTitle
            title="الملخص المفاهيمي للحفظ"
            hint="اكتب فقط العناصر المفاهيمية المقررة وحدد العبارات التي يخفيها الطالب للاستذكار."
            action={
              <Button size="sm" tone="secondary" onClick={() => setEditingMemId(null)}>
                + إضافة عنصر مفاهيمي
              </Button>
            }
          />

          {editingMemId === null ? (
            <InlineTextBlockEditor
              entity="memorization"
              editingId={null}
              initialValues={blank('memorization', null, sortedMem.length)}
              sections={sections}
              busy={busy}
              onSave={async (vals) => {
                if (await onSave('memorization', null, vals)) setEditingMemId(undefined)
              }}
              onCancel={() => setEditingMemId(undefined)}
            />
          ) : null}

          {sortedMem.length === 0 && editingMemId === undefined ? (
            <Card>
              <p className="text-[16px] text-muted">
                لا توجد عناصر مفاهيمية للحفظ في هذه الوحدة بعد. اضغط «+ إضافة عنصر مفاهيمي».
              </p>
            </Card>
          ) : (
            <ol className="space-y-3">
              {sortedMem.map((item, idx) => {
                const id = String(item.id)
                const hidden = Array.isArray(item.hidden_phrases)
                  ? item.hidden_phrases.map((x) => String(x)).filter(Boolean)
                  : []
                const isOfficial = item.is_official_conceptual !== false
                const hasTitle = typeof item.title === 'string' && item.title.trim().length > 0
                const hiddenInMemorizeOnly = item.show_in_memorize === false
                const archivedGlobally = item.status === 'archived'
                const isHiddenInMemorize = hiddenInMemorizeOnly || archivedGlobally

                if (editingMemId === id) {
                  return (
                    <li key={id}>
                      <InlineTextBlockEditor
                        entity="memorization"
                        editingId={id}
                        initialValues={fromRow('memorization', item, [], undefined, [], [])}
                        sections={sections}
                        busy={busy}
                        hidden={hiddenInMemorizeOnly}
                        hideLabel="إخفاء من الملخص"
                        showLabel="إظهار في الملخص"
                        onSave={async (vals) => {
                          if (await onSave('memorization', id, vals)) setEditingMemId(undefined)
                        }}
                        onToggleVisibility={
                          onToggleVisibility
                            ? async () => {
                                await onToggleVisibility(
                                  'memorization',
                                  id,
                                  hiddenInMemorizeOnly,
                                  'memorize',
                                )
                              }
                            : undefined
                        }
                        onDelete={async () => {
                          if (await onDelete('memorization', id)) setEditingMemId(undefined)
                        }}
                        onCancel={() => setEditingMemId(undefined)}
                      />
                    </li>
                  )
                }
                return (
                  <li
                    key={id}
                    className={`rounded-card border-2 p-4 space-y-2 ${
                      isHiddenInMemorize
                        ? 'border-dashed border-muted bg-surface-tint/70 opacity-85'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular text-[15px] font-bold text-secondary">
                          {idx + 1}
                        </span>
                        {hasTitle ? (
                          <strong className="text-[17px] text-primary">{String(item.title)}</strong>
                        ) : (
                          <Badge tone="warning">بدون عنوان</Badge>
                        )}
                        <Badge tone={isOfficial ? 'info' : 'warning'}>
                          {isOfficial ? 'مفاهيمي مقرر' : 'إثرائي / غير مدمج في احفظ'}
                        </Badge>
                        {isHiddenInMemorize ? (
                          <Badge tone="neutral">
                            {archivedGlobally
                              ? 'مؤرشف (مخفي كلياً)'
                              : item.show_in_lesson !== false
                                ? 'مخفي في الملخص · ظاهر في الشرح'
                                : 'مخفي في الملخص'}
                          </Badge>
                        ) : null}
                        {hidden.length > 0 ? (
                          <Badge tone="success">{hidden.length} عبارات مخفية للتسميع</Badge>
                        ) : (
                          <Badge tone="warning">عبارات التسميع المخفية غير محددة</Badge>
                        )}
                      </div>
                      <ItemVisibilityActions
                        hidden={isHiddenInMemorize}
                        busy={busy}
                        hideLabel="إخفاء من الملخص"
                        showLabel="إظهار في الملخص"
                        editLabel="تعديل"
                        deleteLabel="حذف"
                        onToggleVisibility={
                          onToggleVisibility
                            ? () =>
                                void onToggleVisibility(
                                  'memorization',
                                  id,
                                  hiddenInMemorizeOnly,
                                  'memorize',
                                )
                            : undefined
                        }
                        onEdit={() => setEditingMemId(id)}
                        onDelete={() => void onDelete('memorization', id)}
                      />
                    </div>
                    <BookSegments body={String(item.body ?? '')} />
                  </li>
                )
              })}
            </ol>
          )}
        </section>
      ) : subTab === 'mindmap' ? (
        <ReviewMindmapEditor
          unitTitle={unitTitle}
          mindmap={mindmap}
          mindmapNodes={mindmapNodes}
          memorization={sortedMem}
          busy={busy}
          focusNodeId={focusTarget?.entity === 'mindmap' ? focusTarget.itemId : null}
          onSaveMeta={onSaveMeta}
          onSaveNode={onSave}
          onToggleVisibilityNode={onToggleVisibility}
          onDeleteNode={onDelete}
        />
      ) : (
        <section className="space-y-4">
          <SectionTitle
            title="بطاقات المراجعة للوحدة"
            hint={`إجمالي البطاقات: ${sortedCards.length} — تُدرس بطاقةً ببطاقة في «احفظ» مع التكرار المتباعد (FSRS)، كما يمكن عرضها كاملةً.`}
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
              onToggleVisibility={
                editingCardId && onToggleVisibility
                  ? async () => {
                      const rawCard = sortedCards.find((c) => String(c.id) === editingCardId)
                      await onToggleVisibility(
                        'flashcard',
                        editingCardId,
                        rawCard?.status === 'archived',
                      )
                    }
                  : undefined
              }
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
                label:
                  currentCard.status === 'archived'
                    ? 'مخفية عن الطالب'
                    : (STATUS_LABELS[String(currentCard.status)] ?? String(currentCard.status)),
                tone: STATUS_TONES[String(currentCard.status)] ?? 'neutral',
              }}
              secondaryBadge={currentCard.card_type ? String(currentCard.card_type) : 'بدون تصنيف'}
              counterText={`${safeCardIdx + 1} / ${sortedCards.length}`}
              enableSpaceShortcut={false}
              footer={
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <ItemVisibilityActions
                    hidden={currentCard.status === 'archived'}
                    busy={busy}
                    hideLabel="إخفاء البطاقة"
                    showLabel="إظهار البطاقة"
                    editLabel="تعديل البطاقة مباشرة"
                    deleteLabel="حذف البطاقة"
                    onToggleVisibility={
                      onToggleVisibility
                        ? () =>
                            void onToggleVisibility(
                              'flashcard',
                              String(currentCard.id),
                              currentCard.status === 'archived',
                            )
                        : undefined
                    }
                    onEdit={() => setEditingCardId(String(currentCard.id))}
                    onDelete={() => void onDelete('flashcard', String(currentCard.id))}
                  />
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
      )}
    </div>
  )
}
