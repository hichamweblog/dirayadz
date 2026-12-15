import { createFileRoute, Link } from '@tanstack/react-router'
import { Alert, Card } from '#/components/ui/primitives'
import {
  CoverageBoardTable,
  CoverageEmptyNotice,
  CoverageSummary,
  FrameworksPanel,
} from '#/features/admin/components/CoverageBoard'
import { buildUnitRows, parseCoverageBoard } from '#/features/admin/logic/coverage-board'
import { coverageBoardFn } from '#/features/admin/server/reference.fns'

export const Route = createFileRoute('/admin/coverage')({
  loader: () => coverageBoardFn(),
  component: AdminCoveragePage,
})

/** لوحة تغطية الطبقة المرجعية: أي مرحلة يمكن تقديمها في كل وحدة، وأين تنقص المواد. */
function AdminCoveragePage() {
  const result = Route.useLoaderData()

  if (!result.ok) {
    return (
      <Alert tone="danger" title="تعذّر تحميل لوحة التغطية">
        {result.message}
      </Alert>
    )
  }

  const board = parseCoverageBoard(result.data.board)
  const rows = buildUnitRows(board)

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-chapter">تغطية المحتوى</h1>
        <p className="text-[16px] text-muted">
          الأرقام من قاعدة البيانات مباشرة، والحكم لكل مرحلة من منطق التغطية نفسه الذي يقرأه مسار
          الطالب. لا تُعرض هنا نسبة إتقان — بل ما يمكن تقديمه فعلًا وما ينقص.
        </p>
      </header>

      <CoverageSummary counts={board.summaryCounts} />

      {rows.length === 0 ? (
        <CoverageEmptyNotice />
      ) : (
        <Card className="space-y-3">
          <h2 className="text-xl font-extrabold text-primary">حسب الوحدة</h2>
          <CoverageBoardTable rows={rows} />
          <p className="text-[14px] text-muted">
            للتحرير:{' '}
            <Link to="/admin/units" className="font-semibold text-link underline">
              المنهج والوحدات
            </Link>{' '}
            ثم تبويب «الطبقة المرجعية» في كل وحدة.
          </p>
        </Card>
      )}

      <FrameworksPanel frameworks={board.methodologyFrameworks} />
    </div>
  )
}
