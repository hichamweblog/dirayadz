import { Link } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Badge, Button, Card } from '#/components/ui/primitives'
import { useUnitCmsMutations } from '#/features/admin/hooks/useUnitCmsMutations'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  ADMIN_WORKSPACE_TABS,
  type AdminWorkspaceTab,
  entityToWorkspaceTab,
  STATUS_LABELS,
  STATUS_TONES,
} from '#/features/admin/logic/wysiwyg'
import { DraftContext, useEditorDrafts } from '../hooks/use-editor-drafts'
import { Concepts } from './cms/ConceptFields'
import { ExamWysiwygTab } from './cms/ExamWysiwygTab'
import { type CmsRow, listFor } from './cms/form-state'
import { LessonWysiwygTab } from './cms/LessonWysiwygTab'
import { PracticeWysiwygTab } from './cms/PracticeWysiwygTab'
import { QualityPanel } from './cms/QualityPanel'
import { ReferenceLayerTab } from './cms/ReferenceLayerTab'
import { ReviewWysiwygTab } from './cms/ReviewWysiwygTab'
import { RevisionsDrawer } from './cms/RevisionsDrawer'
import { UnitMetaCard } from './cms/UnitMetaCard'

type UnitHeader = {
  id: string
  title_ar: string
  subtitle_ar: string | null
  learning_objective?: string | null
  official_unit_numbers?: number[] | null
  is_free: boolean
  status: string
  position: number
  updated_at?: string | null
}

type Payload = {
  nodes: { id: string; title: string }[]
  sections: CmsRow[]
  blocks: CmsRow[]
  memorization: CmsRow[]
  flashcards: CmsRow[]
  practice: CmsRow[]
  examQuestions: CmsRow[]
  texts: CmsRow[]
  tables: CmsRow[]
  distinctionTables: CmsRow[]
  rules: CmsRow[]
  benefits: CmsRow[]
  choices: CmsRow[]
  answerKeys: CmsRow[]
  examSubQuestions: CmsRow[]
  modelAnswers: CmsRow[]
  mindmap: CmsRow | null
  mindmapNodes: CmsRow[]
  revisions: CmsRow[]
}

export function UnitContentEditor({
  unit,
  sections,
  payload,
  initialEntity,
  initialItemId,
}: {
  unit: UnitHeader
  sections: CmsRow[]
  payload: Payload
  initialEntity?: CmsEntity | null
  initialItemId?: string | null
}) {
  const [tab, setTab] = useState<AdminWorkspaceTab>(() =>
    initialEntity ? entityToWorkspaceTab(initialEntity) : 'lesson',
  )
  const [showMeta, setShowMeta] = useState(false)
  const [showRevisions, setShowRevisions] = useState(false)
  const lastDeepLinkRef = useRef<string | null>(null)

  useEffect(() => {
    const token = `${initialEntity ?? ''}:${initialItemId ?? ''}`
    if (!initialEntity && !initialItemId) {
      lastDeepLinkRef.current = null
      return
    }
    if (lastDeepLinkRef.current === token) return
    lastDeepLinkRef.current = token
    if (initialEntity) setTab(entityToWorkspaceTab(initialEntity))
  }, [initialEntity, initialItemId])

  const focusTarget = useMemo(
    () =>
      initialItemId
        ? { entity: initialEntity ?? ('lesson_block' as CmsEntity), itemId: initialItemId }
        : null,
    [initialEntity, initialItemId],
  )

  function resolveUpdatedAt(key: string): string | null {
    if (key === 'meta') return typeof unit.updated_at === 'string' ? unit.updated_at : null
    if (key === 'mindmap_meta') {
      return typeof payload.mindmap?.updated_at === 'string' ? payload.mindmap.updated_at : null
    }
    const splitAt = key.indexOf(':')
    if (splitAt <= 0) return null
    const entity = key.slice(0, splitAt) as CmsEntity
    const id = key.slice(splitAt + 1)
    if (!id || id === 'new') return null
    const rows = entity === 'section' ? sections : listFor(payload, entity)
    const row = rows.find((item) => String(item.id) === id)
    return typeof row?.updated_at === 'string' ? row.updated_at : null
  }

  const drafts = useEditorDrafts(resolveUpdatedAt)
  const mutations = useUnitCmsMutations(
    unit.id,
    (key) => drafts.write(key),
    drafts.expectedUpdatedAt,
  )

  const tabCounts: Record<AdminWorkspaceTab, number> = {
    lesson: sections.length + payload.blocks.length + payload.tables.length,
    review: payload.flashcards.length + payload.mindmapNodes.length,
    practice: payload.practice.length,
    exam: payload.examQuestions.length,
    reference: payload.nodes.length,
  }

  return (
    <DraftContext.Provider value={drafts}>
      <div className="space-y-6">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <Link to="/admin/units" className="text-[14px] font-semibold text-link underline">
                ← كل الوحدات
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[24px] font-extrabold text-primary sm:text-[28px]">
                  <bdi dir="ltr">{unit.id}</bdi> — {unit.title_ar}
                </h1>
                <Badge tone={STATUS_TONES[unit.status] ?? 'neutral'}>
                  {STATUS_LABELS[unit.status] ?? unit.status}
                </Badge>
                {unit.is_free ? <Badge tone="info">مجانية</Badge> : null}
              </div>
              {unit.subtitle_ar ? (
                <p className="text-[15px] text-muted">{unit.subtitle_ar}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                to="/units/$unitId"
                target="_blank"
                rel="noreferrer"
                params={{ unitId: unit.id }}
                search={{ tab: tab === 'reference' ? 'lesson' : tab }}
                className="inline-flex min-h-11 items-center justify-center rounded-control border-2 border-border bg-surface px-3.5 text-[14px] font-bold text-text transition hover:bg-surface-soft"
              >
                معاينة المالك مع المسودات
              </Link>
              <Button
                size="sm"
                tone={showMeta ? 'primary' : 'secondary'}
                onClick={() => setShowMeta((prev) => !prev)}
              >
                بيانات الوحدة والنشر
              </Button>
              <Button
                size="sm"
                tone={showRevisions ? 'primary' : 'secondary'}
                onClick={() => setShowRevisions((prev) => !prev)}
              >
                سجل النسخ ({payload.revisions.length})
              </Button>
            </div>
          </div>

          <nav aria-label="تبويبات محرر الوحدة المرئي" className="border-t border-border-soft pt-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {ADMIN_WORKSPACE_TABS.map((item) => {
                const active = tab === item.tab
                return (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => setTab(item.tab)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-control border-2 px-3 text-[16px] font-bold transition ${
                      active
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-border bg-surface text-text hover:border-primary/40 hover:bg-surface-soft'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[13px] tabular ${
                        active ? 'bg-surface/20 text-on-primary' : 'bg-surface-soft text-muted'
                      }`}
                    >
                      {tabCounts[item.tab]}
                    </span>
                  </button>
                )
              })}
            </div>
          </nav>
        </Card>

        <QualityPanel unitId={unit.id} data={payload} />
        {(mutations.busy || drafts.drafts.size > 0) && (
          <p
            role="status"
            className="sticky top-0 z-20 border-b border-border bg-warning-soft p-3 text-base text-warning"
          >
            {mutations.busy
              ? 'جارٍ الحفظ…'
              : `تنبيه: ${drafts.drafts.size} تعديلات غير محفوظة. تبقى في هذه الوحدة حتى مغادرتها. افتح العنصر نفسه لاستكمال التعديل.`}
          </p>
        )}
        {mutations.error ? <Alert tone="danger">{mutations.error}</Alert> : null}
        {mutations.notice ? <Alert tone="success">{mutations.notice}</Alert> : null}

        {showMeta ? (
          <UnitMetaCard
            unit={unit}
            busy={mutations.busy}
            onStart={() => {
              mutations.setBusy(true)
              mutations.clearMessages()
            }}
            onResult={async (result, notice) => {
              await mutations.reportActionResult(result, notice)
            }}
          />
        ) : null}

        {showRevisions ? (
          <RevisionsDrawer
            revisions={payload.revisions}
            busy={mutations.busy || drafts.drafts.size > 0}
            onRestore={async (revisionId) => {
              await mutations.restoreRevision(revisionId)
            }}
            onClose={() => setShowRevisions(false)}
          />
        ) : null}

        <fieldset disabled={mutations.busy} className="min-w-0">
          {tab === 'lesson' ? (
            <LessonWysiwygTab
              unit={unit}
              sections={sections}
              blocks={payload.blocks}
              memorization={payload.memorization}
              tables={payload.tables}
              distinctionTables={payload.distinctionTables}
              texts={payload.texts}
              rules={payload.rules}
              benefits={payload.benefits}
              busy={mutations.busy}
              focusTarget={
                focusTarget && entityToWorkspaceTab(focusTarget.entity) === 'lesson'
                  ? focusTarget
                  : null
              }
              onSave={mutations.saveEntity}
              onDelete={mutations.deleteEntity}
            />
          ) : null}

          {tab === 'review' ? (
            <ReviewWysiwygTab
              unitTitle={unit.title_ar}
              sections={sections}
              mindmap={payload.mindmap}
              mindmapNodes={payload.mindmapNodes}
              memorization={payload.memorization}
              flashcards={payload.flashcards}
              busy={mutations.busy}
              focusTarget={
                focusTarget && entityToWorkspaceTab(focusTarget.entity) === 'review'
                  ? focusTarget
                  : null
              }
              onSaveMeta={mutations.saveMindmapMeta}
              onSave={mutations.saveEntity}
              onDelete={mutations.deleteEntity}
            />
          ) : null}

          <Concepts.Provider value={payload.nodes}>
            {tab === 'practice' ? (
              <PracticeWysiwygTab
                practice={payload.practice}
                choices={payload.choices}
                answerKeys={payload.answerKeys}
                texts={payload.texts}
                busy={mutations.busy}
                focusItemId={
                  focusTarget && entityToWorkspaceTab(focusTarget.entity) === 'practice'
                    ? focusTarget.itemId
                    : null
                }
                onSave={mutations.saveEntity}
                onDelete={mutations.deleteEntity}
              />
            ) : null}

            {tab === 'exam' ? (
              <ExamWysiwygTab
                examQuestions={payload.examQuestions}
                examSubQuestions={payload.examSubQuestions}
                modelAnswers={payload.modelAnswers}
                texts={payload.texts}
                busy={mutations.busy}
                focusItemId={
                  focusTarget && entityToWorkspaceTab(focusTarget.entity) === 'exam'
                    ? focusTarget.itemId
                    : null
                }
                onSave={mutations.saveEntity}
                onDelete={mutations.deleteEntity}
              />
            ) : null}
          </Concepts.Provider>
          {tab === 'reference' ? <ReferenceLayerTab unitId={unit.id} /> : null}
        </fieldset>
      </div>
    </DraftContext.Provider>
  )
}
