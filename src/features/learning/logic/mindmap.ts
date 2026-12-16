export type MindmapRawNodeInput = {
  id: string
  parentId: string | null
  title: string
  summaryContent?: string | null
  memorizationId?: string | null
  nodeIds?: string[]
}

export type MindmapBranchNode = {
  id: string
  parentId: string | null
  title: string
  summaryContent: string | null
  memorizationId: string | null
  nodeIds: string[]
  children: MindmapBranchNode[]
}

export function buildMindmapTree(nodes: MindmapRawNodeInput[]): {
  roots: MindmapBranchNode[]
} {
  const byParent = new Map<string | null, MindmapRawNodeInput[]>()
  for (const node of nodes) {
    const key = node.parentId ?? null
    const list = byParent.get(key)
    if (list) list.push(node)
    else byParent.set(key, [node])
  }

  const visited = new Set<string>()
  const build = (node: MindmapRawNodeInput): MindmapBranchNode => {
    visited.add(node.id)
    const rawChildren = byParent.get(node.id) ?? []
    const children: MindmapBranchNode[] = []
    for (const child of rawChildren) {
      if (!visited.has(child.id)) children.push(build(child))
    }
    return {
      id: node.id,
      parentId: node.parentId,
      title: node.title,
      summaryContent: node.summaryContent ?? null,
      memorizationId: node.memorizationId ?? null,
      nodeIds: node.nodeIds ?? [],
      children,
    }
  }

  const topNodes = byParent.get(null) ?? []
  const roots = topNodes.filter((node) => !visited.has(node.id)).map(build)
  return { roots }
}

export function countMindmapDescendants(branch: MindmapBranchNode): number {
  let count = 0
  for (const child of branch.children) {
    count += 1 + countMindmapDescendants(child)
  }
  return count
}

export function firstMindmapPreview(branch: MindmapBranchNode): string | null {
  const first = branch.children[0]
  return first ? first.title : null
}

export function findMindmapNodeById(
  roots: readonly MindmapBranchNode[],
  id: string,
): MindmapBranchNode | null {
  for (const root of roots) {
    if (root.id === id) return root
    const nested = findMindmapNodeById(root.children, id)
    if (nested) return nested
  }
  return null
}

export function resolveMindmapNodeSummary(
  node: Pick<MindmapBranchNode, 'summaryContent' | 'memorizationId' | 'nodeIds'>,
  context: {
    memorizationById: ReadonlyMap<string, { title?: string | null; body: string }>
    memorizationByNodeId: ReadonlyMap<string, string[]>
    nodeSummariesById?: ReadonlyMap<string, string>
  },
): string | null {
  if (node.summaryContent?.trim()) return node.summaryContent.trim()
  if (node.memorizationId) {
    const linked = context.memorizationById.get(node.memorizationId)
    if (linked?.body.trim()) {
      return linked.title ? `${linked.title}\n${linked.body}` : linked.body
    }
  }
  const matchedSummaries: string[] = []
  for (const nodeId of node.nodeIds) {
    const bodies = context.memorizationByNodeId.get(nodeId)
    if (bodies) {
      for (const b of bodies) {
        if (b.trim() && !matchedSummaries.includes(b.trim())) matchedSummaries.push(b.trim())
      }
    }
  }
  if (matchedSummaries.length > 0) return matchedSummaries.join('\n\n')
  if (context.nodeSummariesById) {
    const core = node.nodeIds
      .map((id) => context.nodeSummariesById?.get(id))
      .filter((txt): txt is string => Boolean(txt?.trim()))
    if (core.length > 0) return core.join('\n\n')
  }
  return null
}
