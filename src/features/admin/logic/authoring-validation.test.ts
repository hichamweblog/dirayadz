import { describe, expect, it } from 'vite-plus/test'
import {
  type AuthoringUnitSnapshot,
  assertStudentPayloadSafe,
  validateAuthoringUnit,
} from './authoring-validation'

function baseSnapshot(): AuthoringUnitSnapshot {
  return {
    unit: {
      id: 'U01',
      titleAr: 'العقيدة الإسلامية',
      archetype: 'conceptual_aqidah',
      status: 'in_review',
    },
    sections: [{ id: 'U01-SEC-01', title: 'أولاً: التعريف', position: 0 }],
    stages: [
      {
        id: 'U01-STG-01',
        unitId: 'U01',
        sectionId: 'U01-SEC-01',
        stageType: 'understand',
        title: 'بناء الفهم',
        goal: 'فهم معنى العقيدة',
        displayMode: 'guided_cards',
        position: 0,
        isEnabled: true,
        status: 'published',
      },
    ],
    elements: [
      {
        id: 'U01-EL-01',
        unitId: 'U01',
        sectionId: 'U01-SEC-01',
        stageId: 'U01-STG-01',
        elementType: 'concept_definition',
        title: 'تعريف العقيدة',
        body: 'التصديق الجازم بوجود الله.',
        pedagogicalFocus: 'memorize',
        metadata: {
          linguisticMeaning: 'الشد والربط بقوة.',
          technicalDefinition: 'التصديق الجازم بوجود الله.',
        },
        originSource: 'json_sot',
        originRef: 'U01-BLK-002',
        verbatimLocked: false,
        nodeIds: ['U01-K03'],
        position: 0,
        status: 'published',
      },
    ],
    relations: [],
    textIds: ['U01-TXT-01'],
    nodeIds: ['U01-K03'],
  }
}

describe('authoring-validation', () => {
  it('passes valid unit snapshot with zero errors', () => {
    const report = validateAuthoringUnit(baseSnapshot())
    expect(report.errors).toEqual([])
    expect(report.canPublish).toBe(true)
  })

  it('rejects elements missing unit link, invalid ordering, or broken relations', () => {
    const snap = baseSnapshot()
    snap.elements.push({
      id: 'BAD-EL',
      unitId: '',
      sectionId: 'MISSING-SEC',
      stageId: 'MISSING-STAGE',
      elementType: 'scriptural_evidence',
      title: 'دليل بلا سند',
      body: '',
      pedagogicalFocus: 'memorize',
      metadata: { textId: '', inferenceAspect: '' },
      originSource: 'editorial_cms',
      originRef: null,
      verbatimLocked: true,
      nodeIds: [],
      position: -1,
      status: 'draft',
    })
    snap.relations.push({
      id: 'REL-1',
      unitId: 'U01',
      sourceType: 'lesson_block',
      sourceId: 'NON_EXISTENT',
      relationType: 'infers_from',
      targetType: 'religious_text',
      targetId: 'UNKNOWN_TXT',
    })

    const report = validateAuthoringUnit(snap)
    expect(report.canPublish).toBe(false)
    expect(report.errors.some((i) => i.code === 'MISSING_UNIT')).toBe(true)
    expect(report.errors.some((i) => i.code === 'INVALID_ORDER')).toBe(true)
    expect(report.errors.some((i) => i.code === 'MISSING_REQUIRED_FIELD')).toBe(true)
    expect(report.errors.some((i) => i.code === 'BROKEN_RELATION')).toBe(true)
  })

  it('flags ai_suggested items requiring scientific verification before publication', () => {
    const snap = baseSnapshot()
    snap.elements[0] = {
      ...snap.elements[0],
      originSource: 'ai_suggested',
      originRef: null,
    }
    const report = validateAuthoringUnit(snap)
    expect(report.warnings.some((i) => i.code === 'UNVERIFIED_AI_ORIGIN')).toBe(true)
  })

  it('blocks unpublished drafts, in_review, or archived elements from student payloads', () => {
    expect(() =>
      assertStudentPayloadSafe([
        { id: '1', status: 'published' },
        { id: '2', status: 'in_review' },
      ]),
    ).toThrow(/STUDENT_UNPUBLISHED_LEAK/)
    expect(() => assertStudentPayloadSafe([{ id: '3', status: 'archived' }])).toThrow(
      /STUDENT_UNPUBLISHED_LEAK/,
    )
    expect(() => assertStudentPayloadSafe([{ id: '4', status: 'draft' }])).toThrow(
      /STUDENT_UNPUBLISHED_LEAK/,
    )
  })

  it('validates element-type-specific required fields and provenance', () => {
    const snap = baseSnapshot()
    snap.elements.push(
      {
        id: 'EMPTY-CMP',
        unitId: 'U01',
        sectionId: 'U01-SEC-01',
        stageId: 'U01-STG-01',
        elementType: 'comparison',
        title: 'مقارنة ناقصة',
        body: '',
        pedagogicalFocus: 'deduce',
        metadata: { headers: ['واحد فقط'], rows: [] },
        originSource: '',
        originRef: null,
        verbatimLocked: false,
        nodeIds: [],
        position: 1,
        status: 'draft',
      },
      {
        id: 'EMPTY-SUM',
        unitId: 'U01',
        sectionId: 'U01-SEC-01',
        stageId: 'U01-STG-01',
        elementType: 'summary',
        title: null,
        body: '   ',
        pedagogicalFocus: 'memorize',
        metadata: { points: [] },
        originSource: 'editorial_cms',
        originRef: null,
        verbatimLocked: false,
        nodeIds: [],
        position: 2,
        status: 'draft',
      },
      {
        id: 'EMPTY-RECALL',
        unitId: 'U01',
        sectionId: 'U01-SEC-01',
        stageId: 'U01-STG-01',
        elementType: 'recall_check',
        title: null,
        body: '',
        pedagogicalFocus: 'memorize',
        metadata: { prompt: '', expectedAnswer: 'جواب' },
        originSource: 'editorial_cms',
        originRef: null,
        verbatimLocked: false,
        nodeIds: [],
        position: 3,
        status: 'draft',
      },
    )

    const report = validateAuthoringUnit(snap)
    expect(report.canPublish).toBe(false)
    expect(
      report.errors.some((e) => e.entityId === 'EMPTY-CMP' && e.code === 'MISSING_PROVENANCE'),
    ).toBe(true)
    expect(
      report.errors.some((e) => e.entityId === 'EMPTY-CMP' && e.code === 'MISSING_REQUIRED_FIELD'),
    ).toBe(true)
    expect(
      report.errors.some((e) => e.entityId === 'EMPTY-SUM' && e.code === 'MISSING_REQUIRED_FIELD'),
    ).toBe(true)
    expect(
      report.errors.some(
        (e) => e.entityId === 'EMPTY-RECALL' && e.code === 'MISSING_REQUIRED_FIELD',
      ),
    ).toBe(true)
  })
})
