import { Alert, Badge, Card, EmptyState } from '#/components/ui/primitives'
import { type BoardFramework, SUMMARY_LABELS } from '#/features/admin/logic/coverage-board'
import {
  type LearningStage,
  STAGE_ORDER,
  type UnitCoverage,
} from '#/features/learning/logic/coverage'

const STAGE_LABELS_FULL: Record<LearningStage, string> = {
  understand: '1. افهم (الدرس)',
  memorize: '2. احفظ (الملخص)',
  recall: '2. احفظ (بطاقات FSRS)',
  answer: '3. تدرب (التفاعلي)',
  master: '4. أجب بمنهجية',
}

const LEVEL_TONES: Record<string, 'success' | 'warning' | 'danger'> = {
  full: 'success',
  partial: 'warning',
  missing: 'danger',
}
const LEVEL_LABELS: Record<string, string> = {
  full: 'مغطّاة',
  partial: 'جزئية',
  missing: 'مستحيلة',
}

/** لوحة التغطية الإدارية: تعرض جاهزية مواد الأركان الأربعة وكل ركن متوقف. */
export function CoverageBoardTable({
  rows,
}: {
  rows: {
    unit: { id: string; title: string; status: string; isFree: boolean }
    coverage: UnitCoverage
    blockedStages: LearningStage[]
    sectionsWithoutObjective: number
    sectionsWithoutNodes: number
  }[]
}) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-[1000px] border-collapse text-right">
        <thead>
          <tr className="border-b-2 border-text text-[15px]">
            <th className="min-w-[175px] py-3 ps-2 pe-3">الوحدة</th>
            <th className="min-w-[60px] px-2 py-3 whitespace-nowrap">المحاور</th>
            {STAGE_ORDER.map((stage) => (
              <th key={stage} className="min-w-[105px] px-2 py-3">
                {STAGE_LABELS_FULL[stage]}
              </th>
            ))}
            <th className="min-w-[230px] py-3 ps-3 pe-2">فجوات المرجع والمنهجية</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.unit.id} className="border-b border-border align-top">
              <td className="py-3 ps-2 pe-3">
                <bdi dir="ltr" className="font-semibold text-muted">
                  {row.unit.id}
                </bdi>{' '}
                — {row.unit.title}
              </td>
              <td className="px-2 py-3 tabular">{row.coverage.totalSections}</td>
              {STAGE_ORDER.map((stage) => {
                const coverage = row.coverage.stages[stage]
                return (
                  <td key={stage} className="px-2 py-3">
                    <span className="inline-block whitespace-nowrap">
                      <Badge tone={LEVEL_TONES[coverage.level] ?? 'neutral'}>
                        {LEVEL_LABELS[coverage.level] ?? coverage.level}
                      </Badge>
                    </span>
                    <p className="mt-1 whitespace-nowrap text-[15px] text-muted tabular">
                      {coverage.coveredSections}/{coverage.totalSections} محور
                    </p>
                  </td>
                )
              })}
              <td className="py-3 ps-3 pe-2 text-[15px]">
                {row.sectionsWithoutObjective > 0 ? (
                  <p className="text-warning">{row.sectionsWithoutObjective} محور بلا هدف تعلّمي</p>
                ) : null}
                {row.sectionsWithoutNodes > 0 ? (
                  <p className="text-danger">{row.sectionsWithoutNodes} محور بلا عُقد معرفية</p>
                ) : null}
                {row.blockedStages.length > 0 ? (
                  <p className="text-danger">
                    أركان متوقفة: {row.blockedStages.map((s) => STAGE_LABELS_FULL[s]).join('، ')}
                  </p>
                ) : null}
                {row.sectionsWithoutObjective === 0 &&
                row.sectionsWithoutNodes === 0 &&
                row.blockedStages.length === 0 ? (
                  <span className="text-success">لا فجوات طبقة مرجعية</span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CoverageSummary({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts).filter(([, value]) => value > 0)
  if (entries.length === 0) {
    return (
      <Alert tone="success" title="لا فجوات إجمالية">
        كل المواد المنشورة مرتبطة ومفتاحها مكتمل.
      </Alert>
    )
  }
  return (
    <Card className="space-y-2">
      <h2 className="text-xl font-extrabold text-primary">فجوات المحتوى عبر كل الوحدات</h2>
      <ul className="grid gap-2 text-[16px] sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <li
            key={key}
            className="flex items-center justify-between gap-3 rounded-field bg-surface-soft px-3 py-2"
          >
            <span>{SUMMARY_LABELS[key] ?? key}</span>
            <bdi dir="ltr" className="font-bold tabular text-danger">
              {value}
            </bdi>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function FrameworksPanel({ frameworks }: { frameworks: BoardFramework[] }) {
  const approved = frameworks.filter((framework) => framework.approved)
  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-extrabold text-primary">أُطر المنهجية المعتمدة</h2>
      <p className="text-[15px] text-muted">
        لا تُعرض خطوات المنهجية للطالب إلا للإطار المعتمد؛ العدد الحالي:{' '}
        <bdi dir="ltr" className="font-bold">
          {approved.length}
        </bdi>{' '}
        من{' '}
        <bdi dir="ltr" className="font-bold">
          {frameworks.length}
        </bdi>
        .
      </p>
      {approved.length === 0 ? (
        <Alert tone="warning" title="لا إطار معتمد بعد">
          جلسات التدريب تعمل، لكن خطوة «المنهجية» تبقى فارغة حتى يعتمد مالك المحتوى قوالب الأفعال في
          مفتاح الإعدادات <code dir="ltr">methodology_frameworks</code>.
        </Alert>
      ) : (
        <ul className="space-y-2 text-[15px]">
          {approved.map((framework) => (
            <li key={framework.id} className="rounded-field border border-border bg-surface p-3">
              <p className="font-semibold">
                فعل الأمر: <bdi dir="rtl">{framework.commandVerb ?? '—'}</bdi>
              </p>
              <p className="text-muted">
                {framework.steps.filter(Boolean).join(' ← ') || 'بلا خطوات'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function CoverageEmptyNotice() {
  return (
    <EmptyState
      title="لا وحدة بعد"
      description="أنشئ الوحدات من محرّر المحتوى ثم أعد تحميل اللوحة."
    />
  )
}
