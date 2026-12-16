import { describe, expect, it } from 'vite-plus/test'
import {
  CONTENT_STATUSES,
  ELEMENT_TYPE_META,
  isStudentVisibleStatus,
  LESSON_ELEMENT_TYPES,
  parseElementMetadata,
  recommendedStagesForArchetype,
  recommendUnitArchetype,
} from './curriculum-model'

describe('curriculum-model', () => {
  it('classifies diverse Algerian 3AS units into distinct pedagogical archetypes', () => {
    expect(recommendUnitArchetype('U01')).toBe('conceptual_aqidah')
    expect(recommendUnitArchetype('U05')).toBe('usuli_legislative')
    expect(recommendUnitArchetype('U12')).toBe('applied_fiqh')
    expect(recommendUnitArchetype('U14')).toBe('applied_fiqh')
    expect(recommendUnitArchetype('U19')).toBe('scriptural_analysis')
  })

  it('builds tailored stage plans rather than forcing one identical template on all lessons', () => {
    const aqidah = recommendedStagesForArchetype('conceptual_aqidah').map((s) => s.stageType)
    const fiqh = recommendedStagesForArchetype('applied_fiqh').map((s) => s.stageType)
    const script = recommendedStagesForArchetype('scriptural_analysis').map((s) => s.stageType)

    expect(aqidah).toContain('explore')
    expect(aqidah).toContain('understand')
    expect(fiqh).toContain('apply')
    expect(script).toContain('bac_method')
    expect(fiqh.length).toBeGreaterThanOrEqual(5)
    expect(script[0]).toBe('explore')
  })

  it('defines metadata descriptors for all 13 typed educational elements', () => {
    expect(LESSON_ELEMENT_TYPES).toHaveLength(13)
    for (const elementType of LESSON_ELEMENT_TYPES) {
      const meta = ELEMENT_TYPE_META[elementType]
      expect(meta.labelAr.length).toBeGreaterThan(2)
      expect(meta.shortHintAr.length).toBeGreaterThan(4)
      expect(['memorize', 'understand', 'deduce']).toContain(meta.defaultFocus)
    }
  })

  it('parses and normalizes typed element metadata safely with Zod', () => {
    const ev = parseElementMetadata('scriptural_evidence', {
      textId: 'U01-TXT-01',
      inferenceAspect: 'تدل الآية على اختصاص العبادة بالله وحده',
      extractedRulings: ['وجوب إفراد الله بالعبادة'],
      extractedBenefits: ['بيان الغاية من خلق الجن والإنس'],
      keywords: ['ليعبدون', 'الخلق'],
    })
    expect(ev.textId).toBe('U01-TXT-01')
    expect(ev.inferenceAspect).toContain('تدل الآية')
    expect(ev.extractedRulings).toHaveLength(1)
    expect(ev.keywords).toEqual(['ليعبدون', 'الخلق'])
  })

  it('exposes ONLY published content to students across all 4 workflow states', () => {
    expect(CONTENT_STATUSES).toEqual(['draft', 'in_review', 'published', 'archived'])
    expect(isStudentVisibleStatus('published')).toBe(true)
    expect(isStudentVisibleStatus('draft')).toBe(false)
    expect(isStudentVisibleStatus('in_review')).toBe(false)
    expect(isStudentVisibleStatus('archived')).toBe(false)
  })
})
