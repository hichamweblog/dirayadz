import { describe, expect, it } from 'vite-plus/test'
import {
  analyzeCommandVerb,
  analyzeCommandVerbs,
  buildExamGuidanceSections,
  defaultMethodologySteps,
  evaluateExamAnswerability,
  evaluateOpenAnswerElements,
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

describe('analyzeCommandVerbs', () => {
  it('returns distinct command verbs in their original order', () => {
    const analyses = analyzeCommandVerbs({ commandVerb: 'بيّن وعلّل ثم استخرج' })
    expect(analyses.map((analysis) => analysis.verb)).toEqual(['بيّن', 'علّل', 'استخرج'])
  })

  it('finds additional commands in the prompt when metadata only names the first one', () => {
    const analyses = analyzeCommandVerbs({
      commandVerb: 'عرّف',
      prompt: 'عرّف المفهوم، ثم استخرج الدليل وعلّل الحكم.',
    })

    expect(analyses.map((analysis) => analysis.verb)).toEqual(['عرّف', 'استخرج', 'علّل'])
  })
})

describe('buildExamGuidanceSections', () => {
  it('creates a guided section for every command in a multi-part exam question', () => {
    const sections = buildExamGuidanceSections({
      subQuestions: [
        { label: 'أ', commandVerb: 'عرّف', prompt: 'عرّف المصطلح' },
        { label: 'ب', commandVerb: 'استخلص', prompt: 'استخلص الفكرة' },
        { label: 'ج', commandVerb: 'استخرج', prompt: 'استخرج الدليل' },
      ],
      methodologySteps: ['اذكر المعنى الاصطلاحي.'],
    })

    expect(sections.map((section) => `${section.label} — ${section.verb}`)).toEqual([
      'أ — عرّف',
      'ب — استخلص',
      'ج — استخرج',
    ])
    expect(sections[0]?.steps).toEqual(['اذكر المعنى الاصطلاحي.'])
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
  it('refuses open or fill_blank practice items with no model answer', () => {
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'open',
        correctChoiceIds: [],
        modelAnswer: '   ',
      }),
    ).toEqual({ ok: false, code: 'MODEL_ANSWER_MISSING' })
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'fill_blank',
        correctChoiceIds: [],
        modelAnswer: '   ',
      }),
    ).toEqual({ ok: false, code: 'MODEL_ANSWER_MISSING' })
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'fill_blank',
        correctChoiceIds: [],
        modelAnswer: 'التصديق الجازم',
      }),
    ).toEqual({ ok: true })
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
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'true_false',
        correctChoiceIds: [],
        modelAnswer: null,
      }),
    ).toEqual({ ok: false, code: 'ANSWER_KEY_MISSING' })
    expect(
      evaluatePracticeAnswerability({
        selectionMode: 'true_false',
        correctChoiceIds: ['true'],
        modelAnswer: null,
      }),
    ).toEqual({ ok: true })
    for (const mode of ['word_bank', 'categorization', 'matching'] as const) {
      expect(
        evaluatePracticeAnswerability({
          selectionMode: mode,
          correctChoiceIds: [],
          modelAnswer: null,
          hasInteractiveKey: false,
        }),
      ).toEqual({ ok: false, code: 'ANSWER_KEY_MISSING' })
      expect(
        evaluatePracticeAnswerability({
          selectionMode: mode,
          correctChoiceIds: [],
          modelAnswer: null,
          hasInteractiveKey: true,
        }),
      ).toEqual({ ok: true })
    }
  })

  it('refuses exam sub-questions with no model answer', () => {
    expect(evaluateExamAnswerability({ modelAnswer: null })).toEqual({
      ok: false,
      code: 'MODEL_ANSWER_MISSING',
    })
    expect(evaluateExamAnswerability({ modelAnswer: 'الجواب: الجواز' })).toEqual({ ok: true })
  })
})

describe('fill_blank normalization', () => {
  it('normalizes diacritics, hamza forms, teh marbuta, and pipe-separated synonyms', async () => {
    const { matchFillBlankAnswer } = await import('./answering')
    expect(matchFillBlankAnswer('الشَّدُّ والرَّبْطُ', 'الشد والربط | الإحكام')).toBe(true)
    expect(matchFillBlankAnswer('الاحكام', 'الشد والربط | الإحكام')).toBe(true)
    expect(matchFillBlankAnswer('جواب خاطئ', 'الشد والربط | الإحكام')).toBe(false)
  })
})

describe('وظّف and open answer evaluation', () => {
  it('supports وظّف as an application verb', () => {
    const analysis = analyzeCommandVerb({ commandVerb: 'وظّف', prompt: 'وظّف القاعدة في المثال' })
    expect(analysis.status).toBe('tagged')
    if (analysis.status !== 'tagged') return
    expect(analysis.profile.capability).toBe('application')
    expect(defaultMethodologySteps(analysis)).toHaveLength(2)
  })

  it('flags missing criteria and gives tailored guidance without inventing scores', () => {
    const feedback = evaluateOpenAnswerElements({
      studentAnswer: 'العقيدة لغة من العقد وهو الربط',
      modelAnswer:
        'لغة: الشد والربط بقوة.\nاصطلاحاً: التصديق الجازم بوجود الله وملائكته وكتبه ورسله.',
      selfCheckCriteria: [
        'التعريف اللغوي (الشد والربط)',
        'التعريف الاصطلاحي (التصديق الجازم بأركان الإيمان)',
      ],
      commandVerb: 'عرّف',
      prompt: 'عرّف العقيدة الإسلامية لغة واصطلاحاً',
      selfAssessment: 'incomplete',
    })
    expect(feedback.missingElements.some((m) => m.includes('الاصطلاحي'))).toBe(true)
    expect(feedback.irrelevantWarnings.some((w) => w.includes('اصطلاح'))).toBe(true)
    expect(feedback.improvementSuggestions.length).toBeGreaterThan(0)
  })
})
