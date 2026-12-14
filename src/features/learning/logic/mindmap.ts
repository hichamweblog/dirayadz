import type { MindmapNodeView } from '#/features/learning/server/review.fns'

export type MindmapBranchNode = {
  id: string
  title: string
  children: MindmapBranchNode[]
}

export function buildMindmapTree(nodes: MindmapNodeView[]): {
  roots: MindmapBranchNode[]
} {
  const byParent = new Map<string | null, MindmapNodeView[]>()
  for (const node of nodes) {
    const key = node.parentId ?? null
    const list = byParent.get(key)
    if (list) list.push(node)
    else byParent.set(key, [node])
  }

  const visited = new Set<string>()
  const build = (node: MindmapNodeView): MindmapBranchNode => {
    visited.add(node.id)
    const rawChildren = byParent.get(node.id) ?? []
    const children: MindmapBranchNode[] = []
    for (const child of rawChildren) {
      if (!visited.has(child.id)) children.push(build(child))
    }
    return { id: node.id, title: node.title, children }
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
