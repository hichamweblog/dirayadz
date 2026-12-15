import { describe, expect, it } from 'vite-plus/test'
import { parseSessionPayload, parseSubmitResult } from './session-view'

const payload = {
  session: {
    id: '8c8a0d1e-0000-4000-8000-000000000001',
    unit_id: 'u02',
    section_id: null,
    mode: 'practice',
    stage: 'answer',
    status: 'active',
    cursor: 0,
    total: 10,
    started_at: '2026-12-15T10:00:00.000Z',
    expires_at: '2026-12-15T11:30:00.000Z',
  },
  item: {
    ordinal: 0,
    item_type: 'practice',
    item_id: 'p-1',
    section_id: 's-1',
    stage: 'answer',
    guidance: 'guided',
    answered: false,
    outcome: 'pending',
    methodology_steps: [['اقرأ السند', 'حدّد الأمر']],
    practice: {
      kind: 'practice',
      skill: null,
      prompt: 'استخرج الحكم من النص',
      selection_mode: 'single',
      difficulty: 2,
      source: 'extraction',
      text_id: 't-1',
      choices: [
        { id: 'a', body: 'الجواز' },
        { id: 'b', body: 'المنع' },
      ],
      source_text: { kind: 'quran', body: 'نص', reference: 'البقرة 1', surah: 'البقرة' },
      references: [
        {
          id: 'n-1',
          title: 'الربا',
          coreSummary: 'تعريف',
          classification: 'conceptual_element',
          approvalStatus: 'within_approved_scope',
          officialElements: [
            { id: 'CE-02-01', title: 'النص الرسمي', verification: { page: 5, method: 'exact' } },
          ],
        },
      ],
    },
    feedback: null,
  },
  stats: { answered: 0, correct: 0, incorrect: 0, remaining: 10 },
  outcomes: {},
  resumed: false,
}

describe('parseSessionPayload', () => {
  it('reads the served question without any answer key fields', () => {
    const parsed = parseSessionPayload(payload)
    expect(parsed.session.mode).toBe('practice')
    expect(parsed.session.total).toBe(10)
    expect(parsed.item?.guidance).toBe('guided')
    expect(parsed.item?.practice?.choices).toHaveLength(2)
    expect(parsed.item?.methodologySteps).toEqual(['اقرأ السند', 'حدّد الأمر'])
    const element = parsed.item?.references[0]?.officialElements[0]
    expect(element?.label).toBe('النص الرسمي')
    expect(element?.detail).toBe('المقرر، ص 5')
    expect(element?.verification).toBe('مطابقة حرفية للمقرر')
    expect(parsed.item?.practice?.sourceText?.reference).toBe('البقرة 1')
    expect(JSON.stringify(parsed)).not.toContain('correct_choice_ids')
    expect(JSON.stringify(parsed)).not.toContain('model_answer')
  })

  it('keeps the payload free of answer keys even for exam items', () => {
    const parsed = parseSessionPayload({
      ...payload,
      item: {
        item_id: 'sq-1',
        item_type: 'exam_sub',
        exam: {
          prompt: 'علّل',
          references: [
            {
              id: 'n-1',
              title: 'عنصر',
              approval_status: 'needs_verification',
              officialElements: [{ title: 'ع', verification: { page: 9, method: 'weak_fuzzy' } }],
            },
          ],
        },
      },
    })
    const element = parsed.item?.references[0]?.officialElements[0]
    expect(element?.verification).toBe('تطابق ضعيف — يحتاج تحقّقًا يدويًا')
    expect(JSON.stringify(parsed)).not.toContain('model_answer')
  })

  it('degrades safely on unknown or missing shapes', () => {
    const parsed = parseSessionPayload({ session: { mode: 'weird', cursor: 'x' } })
    expect(parsed.session.mode).toBe('practice')
    expect(parsed.session.cursor).toBe(0)
    expect(parsed.item).toBeNull()
    expect(parsed.stats.remaining).toBe(0)
    expect(parsed.resumed).toBe(false)
  })

  it('keeps exam references and paper flags from the server', () => {
    const parsed = parseSessionPayload({
      ...payload,
      session: { ...payload.session, mode: 'exam' },
      item: {
        ...payload.item,
        item_type: 'exam_sub',
        practice: null,
        exam: {
          question_id: 'q-1',
          kind: 'bac',
          year: 2019,
          topic: 'الوقف',
          passage: 'سند',
          label: 'أ',
          command_verb: 'علّل',
          prompt: 'علّل الحكم',
          node_ids: ['n-1'],
        },
      },
    })
    expect(parsed.item?.exam?.commandVerb).toBe('علّل')
    expect(parsed.item?.exam?.year).toBe(2019)
    expect(parsed.item?.practice).toBeNull()
  })
})

describe('parseSubmitResult', () => {
  it('separates grading feedback from the next served item', () => {
    const result = parseSubmitResult({
      attempt_id: '9b9b0d1e-0000-4000-8000-000000000002',
      is_correct: false,
      correct_choice_ids: ['b'],
      model_answer: 'المنع',
      self_check_criteria: ['ذكر الحكم', 'الدليل'],
      explanation: 'لأن...',
      already_submitted: false,
      payload,
    })
    expect(result.attemptId).toBe('9b9b0d1e-0000-4000-8000-000000000002')
    expect(result.isCorrect).toBe(false)
    expect(result.selfCheckCriteria).toHaveLength(2)
    expect(result.payload?.item?.itemId).toBe('p-1')
  })

  it('survives an exam submit that carries no grading fields', () => {
    const result = parseSubmitResult({
      attempt_id: 'x',
      payload: { ...payload, session: { ...payload.session, mode: 'exam' } },
    })
    expect(result.isCorrect).toBeNull()
    expect(result.correctChoiceIds).toEqual([])
    expect(result.payload?.session.mode).toBe('exam')
  })
})
