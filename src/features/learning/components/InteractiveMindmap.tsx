import { useState } from 'react'
import { Badge, Button, Card, SectionTitle } from '#/components/ui/primitives'
import {
  buildMindmapTree,
  countMindmapDescendants,
  firstMindmapPreview,
  type MindmapBranchNode,
} from '#/features/learning/logic/mindmap'
import type { MindmapNodeView } from '#/features/learning/server/review.fns'

function NestedBranchChildren({
  nodes,
  depth = 0,
}: {
  nodes: MindmapBranchNode[]
  depth?: number
}) {
  if (nodes.length === 0) return null
  return (
    <ul
      className={
        depth === 0 ? 'grid gap-3 md:grid-cols-2' : 'mt-2 space-y-1.5 border-s-4 border-border ps-3'
      }
    >
      {nodes.map((child) => (
        <li
          key={child.id}
          className={
            depth === 0
              ? 'min-w-0 rounded-card border-2 border-border bg-surface-soft p-3.5'
              : 'min-w-0 text-[16px] leading-7 text-text'
          }
        >
          <div className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1 shrink-0 font-bold text-secondary">
              {depth === 0 ? '◇' : '•'}
            </span>
            <span
              className={
                depth === 0 ? 'text-[17px] leading-7 font-bold text-text' : 'font-medium text-text'
              }
            >
              {child.title}
            </span>
          </div>
          {child.children.length > 0 ? (
            <NestedBranchChildren nodes={child.children} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  )
}

export function InteractiveMindmap({
  title,
  rootTitle,
  nodes,
}: {
  title: string
  rootTitle: string
  nodes: MindmapNodeView[]
}) {
  const { roots } = buildMindmapTree(nodes)
  const [viewMode, setViewMode] = useState<'interactive' | 'full'>('interactive')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const safeIndex = Math.min(selectedIndex, Math.max(roots.length - 1, 0))
  const activeBranch = roots[safeIndex] ?? null
  const branchCols =
    roots.length <= 2
      ? 'sm:grid-cols-2'
      : roots.length === 4
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : 'sm:grid-cols-2 lg:grid-cols-3'

  return (
    <section aria-label={title} className="space-y-4">
      <SectionTitle
        title={title}
        hint="خريطة ذهنية تفاعلية — اختر المحور لاستحضار عناصره وروابطه بسرعة."
        action={
          roots.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={viewMode === 'interactive'}
                onClick={() => setViewMode('interactive')}
                className={`min-h-12 rounded-control border-2 px-3 text-base font-bold transition ${
                  viewMode === 'interactive'
                    ? 'border-text bg-primary text-on-primary shadow-hard-sm'
                    : 'border-border bg-surface text-text hover:bg-surface-soft'
                }`}
              >
                تركيز تفاعلي
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'full'}
                onClick={() => setViewMode('full')}
                className={`min-h-12 rounded-control border-2 px-3 text-base font-bold transition ${
                  viewMode === 'full'
                    ? 'border-text bg-primary text-on-primary shadow-hard-sm'
                    : 'border-border bg-surface text-text hover:bg-surface-soft'
                }`}
              >
                الشجرة كاملة
              </button>
            </div>
          ) : null
        }
      />

      {roots.length === 0 ? (
        <Card className="bg-surface-soft text-center">
          <p className="font-heading text-[20px] font-extrabold text-primary">{rootTitle}</p>
          <p className="mt-2 text-[16px] text-muted">لم تُضف فروع لهذه الخريطة بعد.</p>
        </Card>
      ) : (
        <Card className="space-y-5 border-2 border-border bg-surface-soft p-4 sm:p-6">
          <div className="mx-auto max-w-[540px] rounded-card border-2 border-text bg-primary p-4 text-center text-on-primary shadow-hard">
            <span className="inline-block rounded-full border-2 border-text bg-accent-cyan px-3 py-0.5 text-base font-bold text-text">
              الموضوع الرئيس
            </span>
            <h3 className="mt-1.5 text-[21px] leading-8 font-extrabold text-on-primary sm:text-[23px]">
              {rootTitle}
            </h3>
          </div>

          {viewMode === 'interactive' ? (
            <div>
              <div className="hidden sm:block" aria-hidden="true">
                <div className="map-stem" />
                <div className="map-rail" />
              </div>

              <ul className={`grid gap-3 ${branchCols}`} aria-label="فروع الخريطة">
                {roots.map((branch, idx) => {
                  const selected = idx === safeIndex
                  const count = countMindmapDescendants(branch)
                  const preview = firstMindmapPreview(branch)
                  return (
                    <li
                      key={branch.id}
                      className={`rounded-card border-2 bg-surface transition-all ${
                        selected
                          ? 'border-text shadow-hard-sm'
                          : 'border-border hover:-translate-y-0.5 hover:border-text'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedIndex(idx)}
                        className="flex min-h-[72px] w-full items-start gap-2.5 p-3.5 text-start"
                      >
                        <span
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border-2 border-text text-[14px] font-extrabold tabular ${
                            selected ? 'bg-primary text-on-primary' : 'bg-accent-yellow text-text'
                          }`}
                        >
                          <bdi>{String(idx + 1).padStart(2, '0')}</bdi>
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[16px] leading-6 font-extrabold text-text">
                              {branch.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className="shrink-0 text-[18px] font-bold text-secondary"
                            >
                              {selected ? '−' : '+'}
                            </span>
                          </div>
                          {preview ? (
                            <p className="line-clamp-1 text-base text-muted">{preview}</p>
                          ) : null}
                          {count > 0 ? (
                            <p className="text-base font-semibold text-secondary tabular">
                              {count} عناصر فرعية
                            </p>
                          ) : null}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>

              {activeBranch ? (
                <div
                  aria-live="polite"
                  className="mt-5 space-y-4 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border-2 border-text bg-primary text-[16px] font-extrabold text-on-primary tabular">
                        <bdi>{String(safeIndex + 1).padStart(2, '0')}</bdi>
                      </span>
                      <div>
                        <p className="text-base font-bold text-secondary">تفاصيل المحور</p>
                        <h4 className="text-[20px] font-extrabold text-primary">
                          {activeBranch.title}
                        </h4>
                      </div>
                    </div>

                    {roots.length > 1 ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          tone="ghost"
                          disabled={safeIndex === 0}
                          onClick={() => setSelectedIndex(safeIndex - 1)}
                        >
                          السابق
                        </Button>
                        <Button
                          size="sm"
                          tone="secondary"
                          disabled={safeIndex >= roots.length - 1}
                          onClick={() => setSelectedIndex(safeIndex + 1)}
                        >
                          التالي
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {activeBranch.children.length > 0 ? (
                    <NestedBranchChildren nodes={activeBranch.children} />
                  ) : (
                    <p className="text-[16px] text-muted">
                      نقطة محورية مستقلة — لا تتفرع إلى عناصر إضافية.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {roots.map((branch, idx) => (
                <div
                  key={branch.id}
                  className="space-y-3 rounded-card border-2 border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control border-2 border-text bg-primary text-[14px] font-extrabold text-on-primary tabular">
                        <bdi>{String(idx + 1).padStart(2, '0')}</bdi>
                      </span>
                      <h4 className="text-[18px] font-extrabold text-primary">{branch.title}</h4>
                    </div>
                    {branch.children.length > 0 ? (
                      <Badge tone="info">{countMindmapDescendants(branch)} عناصر</Badge>
                    ) : null}
                  </div>
                  {branch.children.length > 0 ? (
                    <NestedBranchChildren nodes={branch.children} />
                  ) : (
                    <p className="text-[15px] text-muted">فرع رئيسي دون تفريعات.</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </section>
  )
}
