import { describe, expect, it } from 'vite-plus/test'
import {
  buildAuthoringWorkspaceModel,
  createRecommendedStageScaffold,
  reorderIds,
  serializeElementPayloadForSave,
} from './authoring-model'

describe('authoring-model', () => {
  it('reorders element IDs cleanly for drag-drop and keyboard move actions', () => {
    expect(reorderIds(['A', 'B', 'C', 'D'], 'C', 'up')).toEqual(['A', 'C', 'B', 'D'])
    expect(reorderIds(['A', 'B', 'C', 'D'], 'A', 'down')).toEqual(['B', 'A', 'C', 'D'])
    expect(reorderIds(['A', 'B', 'C', 'D'], 'A', 2)).toEqual(['B', 'C', 'A', 'D'])
    expect(reorderIds(['A', 'B'], 'A', 'up')).toEqual(['A', 'B'])
  })

  it('creates tailored stage scaffold without duplicates or empty goals', () => {
    const stages = createRecommendedStageScaffold('U14', 'applied_fiqh', 0)
    expect(stages.length).toBeGreaterThanOrEqual(5)
    expect(new Set(stages.map((s) => s.id)).size).toBe(stages.length)
    expect(stages.every((s) => s.title.trim().length > 0 && s.goal.trim().length > 0)).toBe(true)
  })

  it('builds authoring workspace model preserving explicit stages and unpublished drafts', () => {
    const model = buildAuthoringWorkspaceModel({
      unit: {
        id: 'U02',
        titleAr: 'وسائل القرآن الكريم في تثبيت العقيدة الإسلامية',
        learningObjective: null,
        archetype: 'conceptual_aqidah',
        status: 'in_review',
      },
      sections: [{ id: 'U02-SEC-01', title: 'أسباب الانحراف', intro: null, position: 0 }],
      stages: [
        {
          id: 'U02-STG-01',
          unitId: 'U02',
          sectionId: 'U02-SEC-01',
          stageType: 'understand',
          title: 'بناء الفهم',
          goal: 'فهم الأسباب',
          displayMode: 'guided_cards',
          position: 0,
          isEnabled: true,
          status: 'draft',
        },
      ],
      blocks: [
        {
          id: 'U02-EL-01',
          unitId: 'U02',
          sectionId: 'U02-SEC-01',
          stageId: 'U02-STG-01',
          kind: 'narrative',
          title: 'مسودة قيد المراجعة',
          elementType: 'explanation',
          pedagogicalFocus: 'understand',
          metadata: { simplifiedExplanation: 'شرح مبسط' },
          originSource: 'editorial_cms',
          originRef: null,
          verbatimLocked: false,
          body: 'الجهل بأصول العقيدة يؤدي إلى الانحراف.',
          emphasis: [],
          nodeIds: ['U02-K01'],
          position: 0,
          status: 'in_review',
        },
      ],
      relations: [],
      memorization: [],
      tables: [],
      distinctionTables: [],
      texts: [],
      rules: [],
      benefits: [],
      includeUnpublished: true,
      nodes: [{ id: 'U02-K01', title: 'الجهل بأصول العقيدة' }],
    })

    expect(model.isLegacyDerived).toBe(false)
    expect(model.elements).toHaveLength(1)
    expect(model.elements[0]?.status).toBe('in_review')

    const serialized = serializeElementPayloadForSave(model.elements[0], {
      starter: 'introduction',
      concept_definition: 'narrative',
      explanation: 'narrative',
      scriptural_evidence: 'narrative',
      ruling_benefit: 'methodology',
      example: 'narrative',
      comparison: 'narrative',
      classification: 'narrative',
      summary: 'memorization',
      keywords_cue: 'memorization',
      recall_check: 'memorization',
      applied_exercise: 'methodology',
      bac_methodology: 'methodology',
    })
    expect(serialized.kind).toBe('narrative')
    expect(serialized.stageId).toBe('U02-STG-01')
    expect(serialized.originSource).toBe('editorial_cms')
  })
})
