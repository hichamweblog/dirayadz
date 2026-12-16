import { Link } from '@tanstack/react-router'
import { CheckIcon, LockIcon } from '#/components/layout/icons'
import { Badge, Card } from '#/components/ui/primitives'
import type { UnitPillarProgress } from '../logic/pillar-progress'
import type { NextUnitSummary } from '../server/pillar'

export function UnitCelebrationCard({
  unitTitle,
  progress,
  nextUnit,
}: {
  unitTitle: string
  progress: UnitPillarProgress
  nextUnit: NextUnitSummary | null
}) {
  if (!progress.isUnitCompleted) return null

  return (
    <Card className="mx-auto max-w-[780px] space-y-4 border-2 border-success bg-success-soft/50 p-5 shadow-hard-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="success">
              <CheckIcon className="h-4 w-4" /> إتمام الوحدة
            </Badge>
            <span className="text-[15px] font-bold text-success tabular">
              الإتقان العام: {progress.overallMasteryPct}%
            </span>
          </div>
          <h2 className="font-heading text-xl font-extrabold text-text">
            أتممت «{unitTitle}» بنسبة إتقان {progress.overallMasteryPct}%
          </h2>
          <p className="text-[15px] leading-7 text-muted">
            أنهيت القراءة والتثبيت والتدريب والمنهجية لهذه الوحدة بنجاح. يمكنك متابعة التقدّم إلى
            الوحدة الموالية أو مراجعة أي قسم بحرّية.
          </p>
        </div>

        {nextUnit ? (
          <Link
            to="/units/$unitId"
            params={{ unitId: nextUnit.id }}
            search={{ tab: 'overview' }}
            className="inline-flex min-h-[52px] items-center gap-2 rounded-control border-2 border-text bg-primary px-5 py-2.5 text-[16px] font-bold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
          >
            {nextUnit.hasAccess ? null : <LockIcon className="h-4 w-4" />}
            <span>الانتقال للوحدة الموالية: {nextUnit.titleAr} ←</span>
          </Link>
        ) : null}
      </div>
    </Card>
  )
}
