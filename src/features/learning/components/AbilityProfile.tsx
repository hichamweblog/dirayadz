import { useEffect, useState } from 'react'
import { Alert } from '#/components/ui/primitives'
import {
  ABILITY_LABELS,
  ABILITY_ORDER,
  type AbilityProfile,
  type DimensionStatus,
} from '../logic/ability'
import { getUnitAbilityFn, type UnitAbilityResult } from '../server/ability.fns'

const STATUS_MARK: Record<DimensionStatus, string> = {
  not_started: 'لم يبدأ',
  developing: 'قيد البناء',
  solid: 'مُتحقَّق',
}

const STATUS_CLASS: Record<DimensionStatus, string> = {
  not_started: 'border-control-border text-muted',
  developing: 'border-warning bg-warning-soft text-warning',
  solid: 'border-success bg-success-soft text-success',
}

/**
 * ملف القدرة: بُعد لكل قدرة، لا متوسط ولا «نسبة إتقان». كل سطر يقول ما وُطِّن
 * عليه فعلاً، والخطوة التالية واحدة مبرَّرة.
 */
export function AbilityProfileCard(props: {
  profile: AbilityProfile
  counts: UnitAbilityResult['counts']
}) {
  const { profile, counts } = props
  return (
    <section
      className="ability-profile mx-auto max-w-[720px] rounded-card border-2 border-control-border bg-canvas p-4"
      aria-labelledby="ability-profile-title"
    >
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ability-profile-title" className="text-[18px]">
          ملف القدرة
        </h2>
        <p className="text-[15px] text-muted">
          أرقام من نشاطك فعلًا: {counts.reviewedCards}/{counts.totalCards} بطاقة، و
          {counts.understandingAttempts} سؤال فهم، و{counts.examAttempts} فرع امتحان.
        </p>
      </header>

      <ul className="flex flex-col gap-2">
        {ABILITY_ORDER.map((dimension) => {
          const assessment = profile.dimensions[dimension]
          return (
            <li
              key={dimension}
              className="rounded-control border-2 border-control-border px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-bold">{ABILITY_LABELS[dimension]}</span>
                <span
                  className={`rounded-full border-2 px-2.5 py-0.5 text-[15px] font-bold ${STATUS_CLASS[assessment.status]}`}
                >
                  {STATUS_MARK[assessment.status]}
                </span>
              </div>
              <p className="mt-1 text-[16px] leading-7 text-text">{assessment.evidence}</p>
              {assessment.nextAction ? (
                <p className="mt-1 text-[15px] leading-7 text-muted">
                  الخطوة التالية: {assessment.nextAction}
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>

      {profile.mastery.blockers.length > 1 ? (
        <Alert tone="info">
          <span className="font-bold">قبل إعلان الإتقان:</span>
          <ul className="mt-1 list-disc ps-5">
            {profile.mastery.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
    </section>
  )
}

/** نسخة الشاشة: تجلب الملف من الخادم عند التحميل. */
export function UnitAbilityCard({ unitId }: { unitId: string }) {
  const [data, setData] = useState<UnitAbilityResult | null>(null)

  useEffect(() => {
    let cancelled = false
    void getUnitAbilityFn({ data: { unitId } }).then((response) => {
      if (!cancelled && response.ok) setData(response.data)
    })
    return () => {
      cancelled = true
    }
  }, [unitId])

  if (!data?.accessible || !data.profile) return null
  return <AbilityProfileCard profile={data.profile} counts={data.counts} />
}
