import { describe, expect, it } from 'vite-plus/test'
import {
  buildMindmapTree,
  countMindmapDescendants,
  findMindmapNodeById,
  firstMindmapPreview,
  resolveMindmapNodeSummary,
} from './mindmap'

describe('mindmap tree helpers', () => {
  it('builds a multi-level tree cleanly and counts descendants accurately', () => {
    const { roots } = buildMindmapTree([
      { id: 'r1', parentId: null, title: 'أولاً: التعريف' },
      { id: 'c1', parentId: 'r1', title: 'لغة', summaryContent: 'العقد: الشد والربط بقوة.' },
      { id: 'c2', parentId: 'r1', title: 'اصطلاحاً', memorizationId: 'MEM-1' },
      { id: 'g1', parentId: 'c2', title: 'أصول الإيمان الستة', nodeIds: ['K-06'] },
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

    const c2Node = findMindmapNodeById(roots, 'c2')
    expect(c2Node?.memorizationId).toBe('MEM-1')
    const g1Node = findMindmapNodeById(roots, 'g1')
    expect(g1Node?.nodeIds).toEqual(['K-06'])
  })

  it('resolves summary content cleanly via direct snippet, linked memorization card, or node_ids fallback', () => {
    const context = {
      memorizationById: new Map([
        ['MEM-1', { title: 'تعريف العقيدة', body: 'التصديق الجازم بوجود الله...' }],
      ]),
      memorizationByNodeId: new Map([['K-06', ['أركان الإيمان الستة تحفظ بالترتيب.']]]),
      nodeSummariesById: new Map([['K-07', 'ملخص العقدة المرجعية']]),
    }

    expect(
      resolveMindmapNodeSummary(
        { summaryContent: 'نص مخصص للعقدة', memorizationId: 'MEM-1', nodeIds: ['K-06'] },
        context,
      ),
    ).toBe('نص مخصص للعقدة')

    expect(
      resolveMindmapNodeSummary(
        { summaryContent: null, memorizationId: 'MEM-1', nodeIds: [] },
        context,
      ),
    ).toContain('التصديق الجازم بوجود الله...')

    expect(
      resolveMindmapNodeSummary(
        { summaryContent: null, memorizationId: null, nodeIds: ['K-06'] },
        context,
      ),
    ).toBe('أركان الإيمان الستة تحفظ بالترتيب.')

    expect(
      resolveMindmapNodeSummary(
        { summaryContent: null, memorizationId: null, nodeIds: ['K-07'] },
        context,
      ),
    ).toBe('ملخص العقدة المرجعية')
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
