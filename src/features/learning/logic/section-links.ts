export function sectionLinks(
  unitId: string,
  nodes: { unit_id: string; id: string; section_id: string | null }[],
  sectionIds: string[],
) {
  const active = new Set(sectionIds)
  const byNode = new Map<string, string>()
  for (const node of nodes) {
    if (node.unit_id === unitId && node.section_id && active.has(node.section_id))
      byNode.set(node.id, node.section_id)
  }
  return (ids: (string | null)[]) => [
    ...new Set(ids.flatMap((id) => (id ? (byNode.get(id) ?? []) : []))),
  ]
}
