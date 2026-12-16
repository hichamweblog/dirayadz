import { useState } from 'react'
import { Alert } from '#/components/ui/primitives'
import { DraftContext, useEditorDrafts } from '#/features/admin/hooks/use-editor-drafts'
import {
  type StudioPayload,
  type StudioUnitHeader,
  useAuthoringStudio,
} from '#/features/admin/hooks/useAuthoringStudio'
import { useUnitCmsMutations } from '#/features/admin/hooks/useUnitCmsMutations'
import type { CmsEntity } from '#/features/admin/logic/cms'
import { ExamWysiwygTab } from '../cms/ExamWysiwygTab'
import { type CmsRow, listFor } from '../cms/form-state'
import { LessonWysiwygTab } from '../cms/LessonWysiwygTab'
import { PracticeWysiwygTab } from '../cms/PracticeWysiwygTab'
import { ReferenceLayerTab } from '../cms/ReferenceLayerTab'
import { ReviewWysiwygTab } from '../cms/ReviewWysiwygTab'
import { RevisionsDrawer } from '../cms/RevisionsDrawer'
import { UnitMetaCard } from '../cms/UnitMetaCard'
import { UnitVideoBar } from '../cms/UnitVideoBar'
import { AuthoringHeader } from './AuthoringHeader'
import { AuthoringMethodologyBar } from './AuthoringMethodologyBar'
import { StudentPreviewPane } from './StudentPreviewPane'

export function AuthoringStudio({
  unit,
  sections,
  payload,
  initialEntity,
  initialItemId,
}: {
  unit: StudioUnitHeader
  sections: CmsRow[]
  payload: StudioPayload
  initialEntity?: CmsEntity | null
  initialItemId?: string | null
}) {
  const [showMeta, setShowMeta] = useState(false)
  const [showRevisions, setShowRevisions] = useState(false)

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
  const studio = useAuthoringStudio({ unit, sections, payload, initialEntity })
  const focusTarget =
    initialItemId && initialEntity ? { entity: initialEntity, itemId: initialItemId } : null

  return (
    <DraftContext.Provider value={drafts}>
      <div className="space-y-4">
        <AuthoringHeader
          unitTitle={unit.title_ar}
          status={unit.status}
          mode={studio.mode}
          counts={{
            sections: sections.length,
            memorize:
              payload.memorization.length + payload.mindmapNodes.length + payload.flashcards.length,
            practice: payload.practice.length,
            exam: payload.examQuestions.length,
            nodes: payload.nodes.length,
          }}
          onModeChange={studio.setMode}
          draftsCount={drafts.drafts.size}
          revisionsCount={payload.revisions.length}
          showRevisions={showRevisions}
          showMeta={showMeta}
          onToggleMeta={() => setShowMeta((v) => !v)}
          onToggleRevisions={() => setShowRevisions((v) => !v)}
        />

        <AuthoringMethodologyBar unit={unit} payload={payload} onNavigatePillar={studio.setMode} />

        {mutations.error ? <Alert tone="danger">{mutations.error}</Alert> : null}
        {mutations.notice ? <Alert tone="success">{mutations.notice}</Alert> : null}

        {showMeta ? (
          <UnitMetaCard
            unit={unit}
            busy={mutations.busy}
            onStart={mutations.clearMessages}
            onResult={async (result, noticeMsg) => {
              await mutations.reportActionResult(result, noticeMsg)
            }}
          />
        ) : null}

        {showRevisions ? (
          <RevisionsDrawer
            revisions={payload.revisions}
            busy={mutations.busy}
            onRestore={async (id) => {
              await mutations.restoreRevision(id)
            }}
            onClose={() => setShowRevisions(false)}
          />
        ) : null}

        {studio.mode === 'understand' ? (
          <div className="space-y-4">
            <UnitVideoBar
              initialVideoUrl={unit.video_url ?? null}
              busy={mutations.busy}
              onSaveVideo={mutations.saveUnitVideo}
            />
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
              focusTarget={focusTarget}
              onSave={mutations.saveEntity}
              onDelete={mutations.deleteEntity}
              onToggleVisibility={mutations.toggleEntityVisibility}
            />
          </div>
        ) : studio.mode === 'memorize' ? (
          <ReviewWysiwygTab
            unitTitle={unit.title_ar}
            sections={sections}
            mindmap={payload.mindmap}
            mindmapNodes={payload.mindmapNodes}
            memorization={payload.memorization}
            flashcards={payload.flashcards}
            focusTarget={focusTarget}
            busy={mutations.busy}
            onSaveMeta={mutations.saveMindmapMeta}
            onSave={mutations.saveEntity}
            onDelete={mutations.deleteEntity}
            onToggleVisibility={mutations.toggleEntityVisibility}
          />
        ) : studio.mode === 'practice' ? (
          <PracticeWysiwygTab
            practice={payload.practice}
            choices={payload.choices}
            answerKeys={payload.answerKeys}
            texts={payload.texts}
            focusItemId={focusTarget?.entity === 'practice' ? focusTarget.itemId : null}
            busy={mutations.busy}
            onSave={mutations.saveEntity}
            onDelete={mutations.deleteEntity}
            onToggleVisibility={mutations.toggleEntityVisibility}
          />
        ) : studio.mode === 'exam' ? (
          <ExamWysiwygTab
            examQuestions={payload.examQuestions}
            examSubQuestions={payload.examSubQuestions}
            modelAnswers={payload.modelAnswers}
            texts={payload.texts}
            focusItemId={focusTarget?.entity === 'exam_question' ? focusTarget.itemId : null}
            busy={mutations.busy}
            onSave={mutations.saveEntity}
            onDelete={mutations.deleteEntity}
            onToggleVisibility={mutations.toggleEntityVisibility}
          />
        ) : studio.mode === 'reference' ? (
          <ReferenceLayerTab unitId={unit.id} />
        ) : (
          <StudentPreviewPane
            unitId={unit.id}
            lesson={studio.previewLesson}
            review={studio.previewReview}
            practicePreview={studio.previewPractice}
            examPreview={studio.previewExam}
            pillar={studio.previewPillar}
            onPillarChange={studio.setPreviewPillar}
            viewport={studio.previewViewport}
            onViewportChange={studio.setPreviewViewport}
          />
        )}
      </div>
    </DraftContext.Provider>
  )
}
