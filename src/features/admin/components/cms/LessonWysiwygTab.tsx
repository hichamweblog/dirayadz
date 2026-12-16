import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card } from '#/components/ui/primitives'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  toContentTables,
  toDistinctionTables,
  toEnrichmentItems,
  toLessonBlocks,
  toLessonSections,
  toMemorizationItems,
  toReligiousTexts,
} from '#/features/admin/logic/wysiwyg'
import { BookSegments } from '#/features/learning/components/lesson/BookSegments'
import { LessonElementStepper } from '#/features/learning/components/lesson/LessonElementStepper'
import {
  LessonContentTableCard,
  LessonDistinctionTableCard,
} from '#/features/learning/components/lesson/LessonTablesSection'
import { type BookElement, buildBookElements } from '#/features/learning/logic/lesson-elements'
import { blank, type CmsRow, type FormState, fromRow } from './form-state'
import { InlineTableGridEditor } from './InlineTableGridEditor'
import {
  EditableStatusRibbon,
  InlineSectionHeaderEditor,
  InlineSimpleItemCard,
  InlineTextBlockEditor,
} from './LessonWysiwygItem'

type ActiveEdit = { entity: CmsEntity; id: string | null; anchorKey: string } | null

export function LessonWysiwygTab({
  unit,
  sections,
  blocks,
  memorization,
  tables,
  distinctionTables,
  texts,
  rules,
  benefits,
  busy,
  focusTarget,
  onSave,
  onDelete,
}: {
  unit: {
    id: string
    title_ar: string
    learning_objective?: string | null
    official_unit_numbers?: number[] | null
  }
  sections: CmsRow[]
  blocks: CmsRow[]
  memorization: CmsRow[]
  tables: CmsRow[]
  distinctionTables: CmsRow[]
  texts: CmsRow[]
  rules: CmsRow[]
  benefits: CmsRow[]
  busy: boolean
  focusTarget: { entity: CmsEntity; itemId: string } | null
  onSave: (entity: CmsEntity, id: string | null, values: FormState) => Promise<string | null>
  onDelete: (entity: CmsEntity, id: string) => Promise<boolean>
}) {
  const elements = buildBookElements({
    sections: toLessonSections(sections),
    blocks: toLessonBlocks(blocks),
    memorization: toMemorizationItems(memorization),
    tables: toContentTables(tables),
    distinctionTables: toDistinctionTables(distinctionTables),
    texts: toReligiousTexts(texts),
    rules: toEnrichmentItems(rules),
    benefits: toEnrichmentItems(benefits),
  })

  const [showAllElements, setShowAllElements] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [activeEdit, setActiveEdit] = useState<ActiveEdit>(null)

  const appliedFocusRef = useRef<string | null>(null)

  const rowMap = new Map<string, CmsRow>()
  for (const list of [
    sections,
    blocks,
    memorization,
    tables,
    distinctionTables,
    texts,
    rules,
    benefits,
  ]) {
    for (const row of list) rowMap.set(String(row.id), row)
  }

  useEffect(() => {
    if (!focusTarget) {
      appliedFocusRef.current = null
      return
    }
    const token = `${focusTarget.entity}:${focusTarget.itemId}`
    if (appliedFocusRef.current === token) return
    appliedFocusRef.current = token
    const idx = elements.findIndex(
      (el) =>
        el.id === focusTarget.itemId ||
        el.blocks.some((b) => b.id === focusTarget.itemId) ||
        el.tables.some((t) => t.id === focusTarget.itemId) ||
        el.distinctionTables.some((dt) => dt.id === focusTarget.itemId) ||
        el.memorization.some((m) => m.id === focusTarget.itemId) ||
        el.rules.some((r) => r.id === focusTarget.itemId) ||
        el.benefits.some((b) => b.id === focusTarget.itemId) ||
        el.texts.some((tx) => tx.id === focusTarget.itemId),
    )
    if (idx >= 0) setActiveIndex(idx)
    setActiveEdit({
      entity: focusTarget.entity,
      id: focusTarget.itemId,
      anchorKey: token,
    })
  }, [focusTarget, elements])

  const safeIndex = Math.min(activeIndex, Math.max(elements.length - 1, 0))
  const visibleElements = showAllElements
    ? elements
    : elements[safeIndex]
      ? [elements[safeIndex]]
      : []

  async function saveAndClose(entity: CmsEntity, id: string | null, values: FormState) {
    const savedId = await onSave(entity, id, values)
    if (savedId) setActiveEdit(null)
  }

  function renderElementCard(element: BookElement, idx: number) {
    const isEditingSection =
      element.sectionId && activeEdit?.entity === 'section' && activeEdit.id === element.sectionId

    return (
      <Card key={element.id} className="space-y-5 border-2 border-primary/20 p-5 sm:p-6">
        {isEditingSection && element.sectionId ? (
          <InlineSectionHeaderEditor
            editingId={element.sectionId}
            initialValues={fromRow(
              'section',
              rowMap.get(element.sectionId) ?? {},
              [],
              undefined,
              [],
              [],
            )}
            busy={busy}
            onSave={(vals) => saveAndClose('section', element.sectionId, vals)}
            onDelete={async () => {
              if (element.sectionId && (await onDelete('section', element.sectionId))) {
                setActiveEdit(null)
              }
            }}
            onCancel={() => setActiveEdit(null)}
          />
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
            <div className="space-y-1">
              <Badge tone={element.kind === 'synthesis' ? 'success' : 'info'}>
                العنصر {idx + 1} من {elements.length}
              </Badge>
              <h3 className="text-[22px] leading-9 text-primary">{element.title}</h3>
              {element.subtitle ? (
                <p className="text-[16px] leading-7 text-muted">{element.subtitle}</p>
              ) : null}
            </div>
            {element.sectionId ? (
              <Button
                size="sm"
                tone="secondary"
                onClick={() =>
                  setActiveEdit({
                    entity: 'section',
                    id: element.sectionId,
                    anchorKey: `sec:${element.sectionId}`,
                  })
                }
              >
                تعديل القسم
              </Button>
            ) : null}
          </div>
        )}

        <div className="space-y-4">
          {element.blocks.map((block, blockIndex) => {
            const raw = rowMap.get(block.id)
            const isEditing = activeEdit?.entity === 'lesson_block' && activeEdit.id === block.id
            if (isEditing && raw) {
              return (
                <InlineTextBlockEditor
                  key={block.id}
                  entity="lesson_block"
                  editingId={block.id}
                  initialValues={fromRow('lesson_block', raw, [], undefined, [], [])}
                  sections={sections}
                  busy={busy}
                  onSave={(vals) => saveAndClose('lesson_block', block.id, vals)}
                  onDelete={async () => {
                    if (await onDelete('lesson_block', block.id)) setActiveEdit(null)
                  }}
                  onCancel={() => setActiveEdit(null)}
                />
              )
            }
            return (
              <div
                key={block.id}
                className="rounded-card border-2 border-transparent p-2.5 transition hover:border-border hover:bg-surface-soft"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[13px] text-muted">
                    {block.kind === 'introduction'
                      ? 'مدخل ومقدمة'
                      : block.kind === 'methodology'
                        ? 'منهجية وضوابط'
                        : 'فقرة درس'}
                  </span>
                  <EditableStatusRibbon
                    status={typeof raw?.status === 'string' ? raw.status : undefined}
                    onEdit={() =>
                      setActiveEdit({
                        entity: 'lesson_block',
                        id: block.id,
                        anchorKey: block.id,
                      })
                    }
                  />
                </div>
                <BookSegments
                  body={block.body}
                  leadingHeadingToSkip={
                    blockIndex === 0 && element.kind === 'section' ? element.title : null
                  }
                />
              </div>
            )
          })}

          {activeEdit?.anchorKey === `new-block:${element.id}` ? (
            <InlineTextBlockEditor
              entity="lesson_block"
              editingId={null}
              initialValues={{
                ...blank('lesson_block', element.sectionId, blocks.length),
                kind:
                  element.kind === 'intro'
                    ? 'introduction'
                    : element.kind === 'synthesis'
                      ? 'methodology'
                      : 'narrative',
              }}
              sections={sections}
              busy={busy}
              onSave={(vals) => saveAndClose('lesson_block', null, vals)}
              onCancel={() => setActiveEdit(null)}
            />
          ) : null}

          {element.memorization.map((item) => {
            const raw = rowMap.get(item.id)
            const isEditing = activeEdit?.entity === 'memorization' && activeEdit.id === item.id
            if (isEditing && raw) {
              return (
                <InlineTextBlockEditor
                  key={item.id}
                  entity="memorization"
                  editingId={item.id}
                  initialValues={fromRow('memorization', raw, [], undefined, [], [])}
                  sections={sections}
                  busy={busy}
                  onSave={(vals) => saveAndClose('memorization', item.id, vals)}
                  onDelete={async () => {
                    if (await onDelete('memorization', item.id)) setActiveEdit(null)
                  }}
                  onCancel={() => setActiveEdit(null)}
                />
              )
            }
            return (
              <div
                key={item.id}
                className="rounded-card border-2 border-border bg-surface-soft p-4"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-primary">
                    عنصر مفاهيمي (يُعرض في «2. احفظ»)
                  </span>
                  <EditableStatusRibbon
                    status={typeof raw?.status === 'string' ? raw.status : undefined}
                    onEdit={() =>
                      setActiveEdit({
                        entity: 'memorization',
                        id: item.id,
                        anchorKey: item.id,
                      })
                    }
                  />
                </div>
                <BookSegments body={item.body} emphasis={item.emphasis} />
              </div>
            )
          })}

          {activeEdit?.anchorKey === `new-mem:${element.id}` ? (
            <InlineTextBlockEditor
              entity="memorization"
              editingId={null}
              initialValues={blank('memorization', null, memorization.length)}
              sections={sections}
              busy={busy}
              onSave={(vals) => saveAndClose('memorization', null, vals)}
              onCancel={() => setActiveEdit(null)}
            />
          ) : null}

          {element.tables.map((table) => {
            const raw = rowMap.get(table.id)
            if (activeEdit?.entity === 'content_table' && activeEdit.id === table.id && raw) {
              return (
                <InlineTableGridEditor
                  key={table.id}
                  entity="content_table"
                  editingId={table.id}
                  initialValues={fromRow('content_table', raw, [], undefined, [], [])}
                  sections={sections}
                  busy={busy}
                  onSave={(vals) => saveAndClose('content_table', table.id, vals)}
                  onDelete={async () => {
                    if (await onDelete('content_table', table.id)) setActiveEdit(null)
                  }}
                  onCancel={() => setActiveEdit(null)}
                />
              )
            }
            return (
              <div key={table.id} className="space-y-1.5">
                <EditableStatusRibbon
                  status={typeof raw?.status === 'string' ? raw.status : undefined}
                  onEdit={() =>
                    setActiveEdit({ entity: 'content_table', id: table.id, anchorKey: table.id })
                  }
                />
                <LessonContentTableCard table={table} />
              </div>
            )
          })}

          {activeEdit?.anchorKey === `new-table:${element.id}` ? (
            <InlineTableGridEditor
              entity="content_table"
              editingId={null}
              initialValues={{
                ...blank('content_table', element.sectionId, tables.length),
                tableType:
                  element.kind === 'synthesis' ? 'memorization_summary' : 'structured_content',
              }}
              sections={sections}
              busy={busy}
              onSave={(vals) => saveAndClose('content_table', null, vals)}
              onCancel={() => setActiveEdit(null)}
            />
          ) : null}

          {element.distinctionTables.map((table) => {
            const raw = rowMap.get(table.id)
            if (activeEdit?.entity === 'distinction_table' && activeEdit.id === table.id && raw) {
              return (
                <InlineTableGridEditor
                  key={table.id}
                  entity="distinction_table"
                  editingId={table.id}
                  initialValues={fromRow('distinction_table', raw, [], undefined, [], [])}
                  sections={sections}
                  busy={busy}
                  onSave={(vals) => saveAndClose('distinction_table', table.id, vals)}
                  onDelete={async () => {
                    if (await onDelete('distinction_table', table.id)) setActiveEdit(null)
                  }}
                  onCancel={() => setActiveEdit(null)}
                />
              )
            }
            return (
              <div key={table.id} className="space-y-1.5">
                <EditableStatusRibbon
                  status={typeof raw?.status === 'string' ? raw.status : undefined}
                  onEdit={() =>
                    setActiveEdit({
                      entity: 'distinction_table',
                      id: table.id,
                      anchorKey: table.id,
                    })
                  }
                />
                <LessonDistinctionTableCard table={table} />
              </div>
            )
          })}

          {activeEdit?.anchorKey === `new-dt:${element.id}` ? (
            <InlineTableGridEditor
              entity="distinction_table"
              editingId={null}
              initialValues={blank(
                'distinction_table',
                element.sectionId,
                distinctionTables.length,
              )}
              sections={sections}
              busy={busy}
              onSave={(vals) => saveAndClose('distinction_table', null, vals)}
              onCancel={() => setActiveEdit(null)}
            />
          ) : null}

          {element.kind === 'synthesis' ? (
            <>
              <div className="space-y-2.5 rounded-card border-2 border-border bg-surface-soft p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[18px] font-bold text-primary">أحكام وقواعد مستنبطة</h4>
                  <Button
                    size="sm"
                    tone="secondary"
                    onClick={() =>
                      setActiveEdit({
                        entity: 'rule',
                        id: null,
                        anchorKey: 'new-rule',
                      })
                    }
                  >
                    + قاعدة / حكم
                  </Button>
                </div>
                {activeEdit?.anchorKey === 'new-rule' ? (
                  <InlineSimpleItemCard
                    entity="rule"
                    item={{ id: 'new-rule', title: '', body: '' }}
                    rawRow={null}
                    isEditing
                    busy={busy}
                    onStartEdit={() => {}}
                    onSave={(vals) => saveAndClose('rule', null, vals)}
                    onCancel={() => setActiveEdit(null)}
                  />
                ) : null}
                {element.rules.map((item) => (
                  <InlineSimpleItemCard
                    key={item.id}
                    entity="rule"
                    item={item}
                    rawRow={rowMap.get(item.id) ?? null}
                    isEditing={activeEdit?.entity === 'rule' && activeEdit.id === item.id}
                    busy={busy}
                    onStartEdit={() =>
                      setActiveEdit({ entity: 'rule', id: item.id, anchorKey: item.id })
                    }
                    onSave={(vals) => saveAndClose('rule', item.id, vals)}
                    onDelete={async () => {
                      if (await onDelete('rule', item.id)) setActiveEdit(null)
                    }}
                    onCancel={() => setActiveEdit(null)}
                  />
                ))}
              </div>

              <div className="space-y-2.5 rounded-card border-2 border-border bg-success-soft p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[18px] font-bold text-success">فوائد وإضاءات منهجية</h4>
                  <Button
                    size="sm"
                    tone="secondary"
                    onClick={() =>
                      setActiveEdit({
                        entity: 'benefit',
                        id: null,
                        anchorKey: 'new-benefit',
                      })
                    }
                  >
                    + فائدة
                  </Button>
                </div>
                {activeEdit?.anchorKey === 'new-benefit' ? (
                  <InlineSimpleItemCard
                    entity="benefit"
                    item={{ id: 'new-benefit', title: '', body: '' }}
                    rawRow={null}
                    isEditing
                    busy={busy}
                    onStartEdit={() => {}}
                    onSave={(vals) => saveAndClose('benefit', null, vals)}
                    onCancel={() => setActiveEdit(null)}
                  />
                ) : null}
                {element.benefits.map((item) => (
                  <InlineSimpleItemCard
                    key={item.id}
                    entity="benefit"
                    item={item}
                    rawRow={rowMap.get(item.id) ?? null}
                    isEditing={activeEdit?.entity === 'benefit' && activeEdit.id === item.id}
                    busy={busy}
                    onStartEdit={() =>
                      setActiveEdit({ entity: 'benefit', id: item.id, anchorKey: item.id })
                    }
                    onSave={(vals) => saveAndClose('benefit', item.id, vals)}
                    onDelete={async () => {
                      if (await onDelete('benefit', item.id)) setActiveEdit(null)
                    }}
                    onCancel={() => setActiveEdit(null)}
                  />
                ))}
              </div>

              <div className="space-y-3 rounded-card border-2 border-border bg-surface-soft p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[18px] font-bold text-primary">
                    النصوص والشواهد الشرعية المعتمدة ({element.texts.length})
                  </h4>
                  <Button
                    size="sm"
                    tone="secondary"
                    onClick={() =>
                      setActiveEdit({
                        entity: 'religious_text',
                        id: null,
                        anchorKey: 'new-text',
                      })
                    }
                  >
                    + نص شرعي
                  </Button>
                </div>
                {activeEdit?.anchorKey === 'new-text' ? (
                  <InlineSimpleItemCard
                    entity="religious_text"
                    item={{ id: 'new-text', body: '' }}
                    rawRow={null}
                    isEditing
                    busy={busy}
                    onStartEdit={() => {}}
                    onSave={(vals) => saveAndClose('religious_text', null, vals)}
                    onCancel={() => setActiveEdit(null)}
                  />
                ) : null}
                {element.texts.map((item) => (
                  <InlineSimpleItemCard
                    key={item.id}
                    entity="religious_text"
                    item={{ id: item.id, body: item.body, textObj: item }}
                    rawRow={rowMap.get(item.id) ?? null}
                    isEditing={activeEdit?.entity === 'religious_text' && activeEdit.id === item.id}
                    busy={busy}
                    onStartEdit={() =>
                      setActiveEdit({ entity: 'religious_text', id: item.id, anchorKey: item.id })
                    }
                    onSave={(vals) => saveAndClose('religious_text', item.id, vals)}
                    onDelete={async () => {
                      if (await onDelete('religious_text', item.id)) setActiveEdit(null)
                    }}
                    onCancel={() => setActiveEdit(null)}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              tone="secondary"
              onClick={() =>
                setActiveEdit({
                  entity: 'lesson_block',
                  id: null,
                  anchorKey: `new-block:${element.id}`,
                })
              }
            >
              + فقرة هنا
            </Button>
            <Button
              size="sm"
              tone="secondary"
              onClick={() =>
                setActiveEdit({
                  entity: 'content_table',
                  id: null,
                  anchorKey: `new-table:${element.id}`,
                })
              }
            >
              + جدول هنا
            </Button>
            {element.kind === 'section' ? (
              <Button
                size="sm"
                tone="secondary"
                onClick={() =>
                  setActiveEdit({
                    entity: 'distinction_table',
                    id: null,
                    anchorKey: `new-dt:${element.id}`,
                  })
                }
              >
                + جدول تمييز
              </Button>
            ) : null}
            {element.kind === 'synthesis' ? (
              <Button
                size="sm"
                tone="secondary"
                onClick={() =>
                  setActiveEdit({
                    entity: 'memorization',
                    id: null,
                    anchorKey: `new-mem:${element.id}`,
                  })
                }
              >
                + ملخص حفظ
              </Button>
            ) : null}
          </div>

          {!showAllElements && elements.length > 1 ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                tone="ghost"
                disabled={safeIndex === 0}
                onClick={() => setActiveIndex(safeIndex - 1)}
              >
                العنصر السابق
              </Button>
              <Button
                size="sm"
                tone="ghost"
                disabled={safeIndex >= elements.length - 1}
                onClick={() => setActiveIndex(safeIndex + 1)}
              >
                العنصر التالي
              </Button>
            </div>
          ) : null}
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            tone={showAllElements ? 'primary' : 'ghost'}
            onClick={() => setShowAllElements((v) => !v)}
          >
            {showAllElements ? 'عرض عنصر بعنصر (مثل الطالب)' : 'عرض كل العناصر دفعة واحدة'}
          </Button>
          <Button
            size="sm"
            tone="secondary"
            onClick={() => setActiveEdit({ entity: 'section', id: null, anchorKey: 'new-section' })}
          >
            + قسم جديد في الدرس
          </Button>
        </div>
      </div>

      {activeEdit?.anchorKey === 'new-section' ? (
        <InlineSectionHeaderEditor
          editingId={null}
          initialValues={blank('section', null, sections.length)}
          busy={busy}
          onSave={(vals) => saveAndClose('section', null, vals)}
          onCancel={() => setActiveEdit(null)}
        />
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[14rem_minmax(0,1fr)]">
        <LessonElementStepper
          unitTitle={unit.title_ar}
          objective={unit.learning_objective ?? null}
          officialUnitNumbers={unit.official_unit_numbers ?? []}
          steps={elements.map((el) => ({ id: el.id, title: el.title, isDone: false }))}
          activeIndex={safeIndex}
          onSelectStep={(nextIdx) => {
            setShowAllElements(false)
            setActiveEdit(null)
            setActiveIndex(nextIdx)
          }}
        />

        <div className="space-y-6">
          {visibleElements.map((element, index) =>
            renderElementCard(element, showAllElements ? index : safeIndex),
          )}
        </div>
      </div>
    </div>
  )
}
