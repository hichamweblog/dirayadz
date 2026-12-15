import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { STAGE_LABELS } from '../logic/coverage'
import type { StageEntry, StageState } from '../logic/stages'
import { getUnitStagesFn } from '../server/stages.fns'

export type { StageEntry, StageState } from '../logic/stages'

const STATE_MARKS: Record<StageState, string> = {
  done: '✓',
  current: '●',
  ready: '○',
  gap: '!',
}

const STATE_TITLES: Record<StageState, string> = {
  done: 'أُنجزت في هذه الوحدة',
  current: 'هذه هي خطوتك الآن',
  ready: 'متاحة حين تجهز لها',
  gap: 'محتواها غير مكتمل بعد',
}

/**
 * شريط المراحل الخمس (أفهم/أحفظ/أسترجع/أجيب بمنهجية/أتقن). لا يعرض نسبة إتقان
 * ولا يرتّب نفسه إلا من إشارات حقيقية تمرّر له من الشاشة الأم.
 */
export function StageTrack(props: { unitId: string; entries: StageEntry[] }) {
  const { unitId, entries } = props
  if (entries.length === 0) return null

  return (
    <ol className="stage-track mx-auto flex max-w-[720px] flex-wrap items-stretch gap-2">
      {entries.map((entry) => {
        const label = STAGE_LABELS[entry.stage]
        const body = (
          <>
            <span
              aria-hidden="true"
              className={`stage-track-mark grid size-7 place-items-center rounded-full border-2 text-[15px] font-bold ${
                entry.state === 'done'
                  ? 'border-success bg-success-soft text-success'
                  : entry.state === 'gap'
                    ? 'border-warning bg-warning-soft text-warning'
                    : entry.state === 'current'
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-control-border bg-canvas text-muted'
              }`}
            >
              {STATE_MARKS[entry.state]}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold leading-6">{label}</span>
              <span className="block text-[13px] leading-5 text-muted">
                {entry.hint ?? STATE_TITLES[entry.state]}
              </span>
            </span>
          </>
        )

        return (
          <li key={entry.stage} className="stage-track-item flex-1 min-w-[150px]">
            {entry.tab ? (
              <Link
                to="/units/$unitId"
                params={{ unitId }}
                search={{ tab: entry.tab }}
                className="flex min-h-14 items-center gap-2 rounded-control border-2 border-control-border bg-canvas px-3 py-2 transition hover:border-primary hover:shadow-hard-sm"
              >
                {body}
              </Link>
            ) : (
              <div className="flex min-h-14 items-center gap-2 rounded-control border-2 border-dashed border-control-border px-3 py-2 opacity-80">
                {body}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** شريط المراحل: يقرأ entries من الشاشة الأم ولا يحسب شيئاً بنفسه. */
export function UnitStageTrack({ unitId }: { unitId: string }) {
  const [entries, setEntries] = useState<StageEntry[] | null>(null)
  useEffect(() => {
    let cancelled = false
    void getUnitStagesFn({ data: { unitId } }).then((response) => {
      if (!cancelled && response.ok) setEntries(response.data.entries)
    })
    return () => {
      cancelled = true
    }
  }, [unitId])
  if (!entries) return null
  return <StageTrack unitId={unitId} entries={entries} />
}
