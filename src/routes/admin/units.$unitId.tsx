import { createFileRoute, Link } from '@tanstack/react-router'
import { z } from 'zod'
import { Alert } from '#/components/ui/primitives'
import { UnitContentEditor } from '#/features/admin/components/UnitContentEditor'
import { CMS_ENTITIES, type CmsEntity } from '#/features/admin/logic/cms'
import { listAdminUnitContentFn } from '#/features/admin/server/content.fns'

const searchSchema = z.object({
  entity: z.enum(CMS_ENTITIES as unknown as [string, ...string[]]).optional(),
  itemId: z.string().optional(),
})

export const Route = createFileRoute('/admin/units/$unitId')({
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  loader: ({ params }) => listAdminUnitContentFn({ data: { unitId: params.unitId } }),
  component: AdminUnitEditorPage,
})

function AdminUnitEditorPage() {
  const result = Route.useLoaderData()
  const { unitId } = Route.useParams()
  const search = Route.useSearch()

  if (!result.ok) {
    return (
      <div className="space-y-3">
        <Alert tone="danger" title="تعذّر تحميل الوحدة">
          {result.message}
        </Alert>
        <Link to="/admin/units" className="font-semibold text-link underline">
          العودة لقائمة المحتوى
        </Link>
      </div>
    )
  }

  const payload = result.data
  if (!payload.unit) {
    return (
      <Alert tone="warning">
        الوحدة غير موجودة: <bdi dir="ltr">{unitId}</bdi>
      </Alert>
    )
  }

  return (
    <div className="space-y-4">
      <nav className="text-[15px] text-muted">
        <Link to="/admin/units" className="font-semibold text-link underline">
          المحتوى
        </Link>{' '}
        / {payload.unit.title_ar}
      </nav>
      <UnitContentEditor
        key={unitId}
        unit={payload.unit}
        sections={payload.sections}
        initialEntity={(search.entity as CmsEntity | undefined) ?? 'lesson_block'}
        initialItemId={search.itemId ?? null}
        payload={{
          schemaExtended: payload.schemaExtended,
          nodes: payload.nodes,
          sections: payload.sections,
          lessonStages: payload.lessonStages,
          blocks: payload.blocks,
          contentRelations: payload.contentRelations,
          memorization: payload.memorization,
          flashcards: payload.flashcards,
          practice: payload.practice,
          examQuestions: payload.examQuestions,
          texts: payload.texts,
          tables: payload.tables,
          distinctionTables: payload.distinctionTables,
          rules: payload.rules,
          benefits: payload.benefits,
          choices: payload.choices,
          answerKeys: payload.answerKeys,
          examSubQuestions: payload.examSubQuestions,
          modelAnswers: payload.modelAnswers,
          mindmap: payload.mindmap,
          mindmapNodes: payload.mindmapNodes,
          revisions: payload.revisions,
        }}
      />
    </div>
  )
}
