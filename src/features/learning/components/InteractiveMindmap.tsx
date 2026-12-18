import { useMemo, useState } from 'react'
import { Badge, Button, Card, EmptyState } from '#/components/ui/primitives'
import { Sheet } from '#/components/ui/Sheet'
import type { MindmapNodeView } from '#/features/learning/server/review.fns'
import {
  buildMindmapTree,
  countMindmapDescendants,
  findMindmapNodeById,
  type MindmapBranchNode,
} from '../logic/mindmap'
import { BookSegments } from './lesson/BookSegments'

function flattenTreeOrder(nodes: readonly MindmapBranchNode[]): MindmapBranchNode[] {
  const ordered: MindmapBranchNode[] = []
  for (const node of nodes) {
    ordered.push(node)
    ordered.push(...flattenTreeOrder(node.children))
  }
  return ordered
}

function collectExpandableIds(nodes: readonly MindmapBranchNode[]): string[] {
  const ids: string[] = []
  for (const node of nodes) {
    if (node.children.length > 0) {
      ids.push(node.id)
      ids.push(...collectExpandableIds(node.children))
    }
  }
  return ids
}

function TreeBranch({
  branch,
  depth,
  selectedId,
  expandedIds,
  onSelect,
  onToggleExpand,
}: {
  branch: MindmapBranchNode
  depth: number
  selectedId: string | null
  expandedIds: ReadonlySet<string>
  onSelect: (id: string) => void
  onToggleExpand: (id: string) => void
}) {
  const hasChildren = branch.children.length > 0
  const isExpanded = expandedIds.has(branch.id)
  const isSelected = selectedId === branch.id
  const childCount = hasChildren ? countMindmapDescendants(branch) : 0

  return (
    <li className="relative space-y-2">
      <div className="flex items-stretch gap-2">
        {hasChildren ? (
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `طيّ فروع ${branch.title}` : `توسيع فروع ${branch.title}`}
            onClick={() => onToggleExpand(branch.id)}
            className="grid size-12 shrink-0 place-items-center rounded-control border-2 border-text bg-surface text-lg font-extrabold text-text transition hover:bg-surface-soft"
          >
            {isExpanded ? '−' : '+'}
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center text-lg font-bold text-border"
          >
            •
          </span>
        )}

        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => {
            onSelect(branch.id)
            if (hasChildren && !isExpanded) onToggleExpand(branch.id)
          }}
          className={`flex min-h-12 flex-1 items-center justify-between gap-2 rounded-control border-2 px-3.5 py-2.5 text-start transition ${
            isSelected
              ? 'border-text bg-primary text-on-primary shadow-hard-sm'
              : depth === 0
                ? 'border-text bg-surface-soft text-text shadow-hard-sm hover:bg-surface'
                : 'border-border bg-surface text-text hover:border-text hover:bg-surface-soft'
          }`}
        >
          <span className="font-heading text-[16px] font-bold leading-7">{branch.title}</span>
          {hasChildren ? (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[13px] font-bold tabular ${
                isSelected ? 'bg-surface/20 text-on-primary' : 'bg-surface-tint text-muted'
              }`}
            >
              {childCount}
            </span>
          ) : null}
        </button>
      </div>

      {hasChildren && isExpanded ? (
        <ul className="ms-5 space-y-2 border-s-2 border-border ps-3 sm:ms-6 sm:ps-4">
          {branch.children.map((child) => (
            <TreeBranch
              key={child.id}
              branch={child}
              depth={depth + 1}
              selectedId={selectedId}
              expandedIds={expandedIds}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      ) : null}
    </li>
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
  const { roots } = useMemo(() => buildMindmapTree(nodes), [nodes])
  const flatNodes = useMemo(() => flattenTreeOrder(roots), [roots])
  const expandableIds = useMemo(() => collectExpandableIds(roots), [roots])

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    return new Set(roots.map((r) => r.id))
  })
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const withContent = flatNodes.find((node) => Boolean(node.summaryContent?.trim()))
    return withContent?.id ?? flatNodes[0]?.id ?? null
  })
  const [showMobileDetails, setShowMobileDetails] = useState(false)

  if (nodes.length === 0 || roots.length === 0) {
    return (
      <EmptyState
        title="المخطط الشجري لهذه الوحدة قيد الإعداد"
        description="ستتوفر الفروع التفاعلية مع ربطها بالملخص المفاهيمي قريبًا."
      />
    )
  }

  const selectedNode =
    (selectedId && findMindmapNodeById(roots, selectedId)) || flatNodes[0] || null
  const parentNode = selectedNode?.parentId
    ? findMindmapNodeById(roots, selectedNode.parentId)
    : null
  const currentIdx = selectedNode ? flatNodes.findIndex((n) => n.id === selectedNode.id) : -1
  const prevNode = currentIdx > 0 ? flatNodes[currentIdx - 1] : null
  const nextNode =
    currentIdx >= 0 && currentIdx < flatNodes.length - 1 ? flatNodes[currentIdx + 1] : null

  const details = selectedNode ? (
    <MindmapNodeDetails
      rootTitle={rootTitle}
      selectedNode={selectedNode}
      parentTitle={parentNode?.title ?? null}
      currentIndex={currentIdx}
      total={flatNodes.length}
      previousNode={prevNode}
      nextNode={nextNode}
      onSelect={selectAndReveal}
    />
  ) : null

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectAndReveal(nodeId: string) {
    setSelectedId(nodeId)
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      setShowMobileDetails(true)
    }
    const target = findMindmapNodeById(roots, nodeId)
    if (target?.parentId) {
      setExpandedIds((prev) => {
        const next = new Set(prev)
        next.add(target.parentId as string)
        return next
      })
    }
  }

  return (
    <div className="@container space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border-2 border-border bg-surface-soft px-4 py-3">
        <div className="space-y-0.5">
          <h3 className="font-heading text-lg font-extrabold text-primary">{title || rootTitle}</h3>
          <p className="text-[15px] text-muted">
            اختر فرعًا من المخطط الشجري لعرض شرحه ومحتواه من الملخص.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" tone="secondary" onClick={() => setExpandedIds(new Set(expandableIds))}>
            توسيع كل الفروع
          </Button>
          <Button size="sm" tone="ghost" onClick={() => setExpandedIds(new Set())}>
            طيّ الكل
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <div className="min-w-0 space-y-3 rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-3">
            <Badge tone="info">محور الوحدة المركزي</Badge>
            <span className="font-heading text-lg font-extrabold text-text">{rootTitle}</span>
          </div>

          <ul aria-label={title || rootTitle} className="space-y-2.5">
            {roots.map((branch) => (
              <TreeBranch
                key={branch.id}
                branch={branch}
                depth={0}
                selectedId={selectedNode?.id ?? null}
                expandedIds={expandedIds}
                onSelect={selectAndReveal}
                onToggleExpand={toggleExpand}
              />
            ))}
          </ul>
        </div>

        <aside
          aria-live="polite"
          aria-label="محتوى العنصر المحدد من الملخص"
          className="hidden lg:sticky lg:top-28 lg:block"
        >
          {details}
        </aside>
      </div>
      {showMobileDetails && selectedNode ? (
        <Sheet title={selectedNode.title} onDismiss={() => setShowMobileDetails(false)}>
          {details}
        </Sheet>
      ) : null}
    </div>
  )
}

function MindmapNodeDetails({
  rootTitle,
  selectedNode,
  parentTitle,
  currentIndex,
  total,
  previousNode,
  nextNode,
  onSelect,
}: {
  rootTitle: string
  selectedNode: MindmapBranchNode
  parentTitle: string | null
  currentIndex: number
  total: number
  previousNode: MindmapBranchNode | null
  nextNode: MindmapBranchNode | null
  onSelect: (id: string) => void
}) {
  return (
    <Card className="space-y-4 border-2 border-text bg-surface shadow-hard">
      <div className="space-y-1.5 border-b-2 border-border-soft pb-3">
        <p className="text-[14px] font-bold text-secondary">
          {parentTitle ? `${rootTitle} ← ${parentTitle}` : rootTitle}
        </p>
        <h4 className="font-heading text-xl font-extrabold text-primary">{selectedNode.title}</h4>
      </div>

      {selectedNode.summaryContent ? (
        <div className="rounded-control border-2 border-border bg-surface-soft/50 p-3.5">
          <BookSegments body={selectedNode.summaryContent} />
        </div>
      ) : (
        <div className="space-y-2.5 rounded-control border-2 border-dashed border-border bg-surface-tint p-3.5 text-[15px] leading-7 text-muted">
          <p>هذا الفرع عنوان جامع، اختر أحد عناصره الفرعية لقراءة مضمون الملخص:</p>
          {selectedNode.children.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {selectedNode.children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => onSelect(child.id)}
                  className="min-h-11 rounded-control border-2 border-text bg-surface px-3 py-1.5 text-[15px] font-bold text-primary hover:bg-surface-soft"
                >
                  {child.title} ←
                </button>
              ))}
            </div>
          ) : (
            <p>لم يُربط نص ملخص بهذا الفرع بعد.</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t-2 border-border-soft pt-3">
        <Button
          size="sm"
          tone="ghost"
          disabled={!previousNode}
          onClick={() => previousNode && onSelect(previousNode.id)}
        >
          السابق →
        </Button>
        <span className="text-[14px] font-bold text-muted tabular">
          {currentIndex + 1} / {total}
        </span>
        <Button
          size="sm"
          tone="secondary"
          disabled={!nextNode}
          onClick={() => nextNode && onSelect(nextNode.id)}
        >
          التالي ←
        </Button>
      </div>
    </Card>
  )
}
