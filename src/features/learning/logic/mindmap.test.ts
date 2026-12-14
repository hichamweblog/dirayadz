import { describe, expect, it } from 'vite-plus/test'
import { buildMindmapTree, countMindmapDescendants, firstMindmapPreview } from './mindmap'

describe('mindmap tree helpers', () => {
  it('builds a multi-level tree cleanly and counts descendants accurately', () => {
    const { roots } = buildMindmapTree([
      { id: 'r1', parentId: null, title: 'أولاً: التعريف' },
      { id: 'c1', parentId: 'r1', title: 'لغة' },
      { id: 'c2', parentId: 'r1', title: 'اصطلاحاً' },
      { id: 'g1', parentId: 'c2', title: 'أصول الإيمان الستة' },
      { id: 'r2', parentId: null, title: 'ثانياً: الآثار' },
    ])

    expect(roots).toHaveLength(2)
    const [firstRoot, secondRoot] = roots
    expect(firstRoot).toBeDefined()
    expect(secondRoot).toBeDefined()
    if (!firstRoot || !secondRoot) return

    expect(firstRoot.children).toHaveLength(2)
    expect(firstRoot.children[1]?.children[0]?.title).toBe('أصول الإيمان الستة')
    expect(countMindmapDescendants(firstRoot)).toBe(3)
    expect(countMindmapDescendants(secondRoot)).toBe(0)
    expect(firstMindmapPreview(firstRoot)).toBe('لغة')
    expect(firstMindmapPreview(secondRoot)).toBeNull()
  })

  it('guards against self-cycles cleanly', () => {
    const { roots } = buildMindmapTree([
      { id: 'r1', parentId: null, title: 'فرع' },
      { id: 'r1', parentId: 'r1', title: 'حلقة' },
    ])
    expect(roots).toHaveLength(1)
    expect(roots[0]?.children).toEqual([])
  })
})
