import { describe, expect, it } from 'vite-plus/test'
import {
  analyzeCommandVerb,
  evaluateExamAnswerability,
  evaluatePracticeAnswerability,
  guidanceLevelFor,
  normalizeCommandText,
} from './answering'

describe('normalizeCommandText', () => {
  it('strips diacritics and unifies letter forms for matching', () => {
    expect(normalizeCommandText('استخرِجْ')).toBe('استخرج')
    expect(normalizeCommandText('أوضِح')).toBe('اوضح')
    expect(normalizeCommandText('- بيّن،')).toBe('بين')
  })
})

describe('analyzeCommandVerb', () => {
  it('tags an approved lexicon verb from the editor field', () => {
    const analysis = analyzeCommandVerb({
      commandVerb: 'استخرج',
      prompt: 'استخرج من النص دليلين',
      templateId: 'vt_extract',
    })
    expect(analysis.status).toBe('tagged')
    if (analysis.status !== 'tagged') return
    expect(analysis.profile.requiresText).toBe(true)
    expect(analysis.profile.answerShape).toBe('evidence')
    expect(analysis.templateId).toBe('vt_extract')
  })

  it('matches a verb ignoring diacritics and empty template ids', () => {
    const analysis = analyzeCommandVerb({ commandVerb: 'اعلّل', prompt: null, templateId: '  ' })
    expect(analysis.status).toBe('none')
    const second = analyzeCommandVerb({ commandVerb: 'استخرِج', prompt: null })
    expect(second.status).toBe('tagged')
    if (second.status !== 'tagged') return
    expect(second.templateId).toBeNull()
  })

  it('picks the first lexicon verb out of a compound editor label', () => {
    const analysis = analyzeCommandVerb({ commandVerb: 'بيّن وعلّل', prompt: null })
    expect(analysis.status).toBe('tagged')
    if (analysis.status !== 'tagged') return
    expect(analysis.verb).toBe('بيّن')
  })

  it('infers a verb from the prompt when the editor left the field empty', () => {
    const analysis = analyzeCommandVerb({
      commandVerb: null,
      prompt: 'علّل: يحرم الربا في البيوع.',
    })
    expect(analysis.status).toBe('inferred')
    if (analysis.status !== 'inferred') return
    expect(analysis.verb).toBe('علّل')
    expect(analysis.profile.answerShape).toBe('reasoning')
  })

  it('reports none when no command can be identified', () => {
    const analysis = analyzeCommandVerb({ commandVerb: null, prompt: 'ما رأيك في هذا الكلام' })
    expect(analysis).toEqual({ status: 'none', verb: null })
  })
})

describe('guidanceLevelFor', () => {
  const base = {
    analysis: analyzeCommandVerb({ commandVerb: 'استخرج', prompt: null }),
    hasModelAnswer: true,
    hasSelfCheckCriteria: true,
    priorIndependentSuccess: true,
    priorAttempts: 3,
  }

  it('reaches independent only with model answer, criteria, history and success', () => {
    expect(guidanceLevelFor(base)).toBe('independent')
  })

  it('stays guided without a model answer to compare against', () => {
    expect(guidanceLevelFor({ ...base, hasModelAnswer: false })).toBe('guided')
  })

  it('stays guided when the command verb is unknown', () => {
    expect(
      guidanceLevelFor({ ...base, analysis: analyzeCommandVerb({ prompt: 'حدثني عن الوقف' }) }),
    ).toBe('guided')
  })

  it('uses semi-guided for inferred verbs and missing criteria', () => {
    expect(
      guidanceLevelFor({
        ...base,
        priorIndependentSuccess: false,
        analysis: analyzeCommandVerb({ prompt: 'استخرج الحكم من النص' }),
      }),
    ).toBe('semi_guided')
    expect(guidanceLevelFor({ ...base, hasSelfCheckCriteria: false })).toBe('semi_guided')
    expect(guidanceLevelFor({ ...base, priorAttempts: 0 })).toBe('semi_guided')
  })
})

describe('answerability gates', () => {
  it('refuses open practice items with no model answer', () => {
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'open',
        correctChoiceIds: [],
        modelAnswer: '   ',
      }),
    ).toEqual({ ok: false, code: 'MODEL_ANSWER_MISSING' })
  })

  it('refuses choice items with an empty key', () => {
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'multiple',
        correctChoiceIds: [],
        modelAnswer: null,
      }),
    ).toEqual({ ok: false, code: 'ANSWER_KEY_MISSING' })
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'single',
        correctChoiceIds: ['b'],
        modelAnswer: null,
      }),
    ).toEqual({ ok: true })
  })

  it('refuses exam sub-questions with no model answer', () => {
    expect(evaluateExamAnswerability({ modelAnswer: null })).toEqual({
      ok: false,
      code: 'MODEL_ANSWER_MISSING',
    })
    expect(evaluateExamAnswerability({ modelAnswer: 'الجواب: الجواز' })).toEqual({ ok: true })
  })
})
