import { expect, it } from 'vite-plus/test'
import { qualityIssues } from './content-quality'

it('flags stale concept references without replacing them', () => {
  const practice = [
    { id: 'a', primary_node_id: 'retired' },
    { id: 'b', primary_node_id: 'valid' },
  ]
  const issues = qualityIssues({
    practice,
    nodes: [{ id: 'valid' }],
    answerKeys: [],
    texts: [],
    examQuestions: [],
    examSubQuestions: [],
    modelAnswers: [],
  })
  expect(issues.filter((i) => i.reason === 'link').map((i) => i.id)).toEqual(['a'])
})

it('flags incomplete multipart answers on their own parent without treating a year as verification', () => {
  const issues = qualityIssues({
    nodes: [],
    practice: [],
    answerKeys: [],
    texts: [],
    examQuestions: [{ id: 'x', year: 2024, kind: 'bac', source: 'unified_json' }],
    examSubQuestions: [
      { id: 'a', question_id: 'x' },
      { id: 'b', question_id: 'x' },
    ],
    modelAnswers: [{ sub_question_id: 'a', model_answer: 'text' }],
  })
  expect(issues.filter((i) => i.id === 'x').map((i) => i.reason)).toEqual(
    expect.arrayContaining(['model', 'verify']),
  )
})

it('flags missing 4-pillar methodology fields and empty leaf mindmap nodes accurately', () => {
  const issues = qualityIssues({
    nodes: [{ id: 'N1' }],
    practice: [],
    answerKeys: [],
    texts: [],
    examQuestions: [{ id: 'EX1', kind: 'suggested', source: 'editorial', methodology_tip: null }],
    examSubQuestions: [{ id: 'SUB1', question_id: 'EX1', command_verb: null, node_ids: ['N1'] }],
    modelAnswers: [
      { sub_question_id: 'SUB1', model_answer: 'جواب', self_check_criteria: ['معيار'] },
    ],
    memorization: [
      {
        id: 'MEM1',
        status: 'published',
        is_official_conceptual: true,
        hidden_phrases: [],
        node_ids: ['N1'],
      },
    ],
    mindmapNodes: [
      {
        id: 'MM_ROOT',
        parent_id: null,
        summary_content: null,
        memorization_id: null,
        node_ids: [],
      },
      {
        id: 'MM_LINKED',
        parent_id: 'MM_ROOT',
        summary_content: null,
        memorization_id: null,
        node_ids: ['N1'],
      },
      {
        id: 'MM_EMPTY',
        parent_id: 'MM_ROOT',
        summary_content: null,
        memorization_id: null,
        node_ids: [],
      },
    ],
  })

  expect(issues).toEqual(
    expect.arrayContaining([
      { entity: 'exam_question', id: 'EX1', reason: 'methodologyTip' },
      { entity: 'exam_question', id: 'EX1', reason: 'commandVerb' },
      { entity: 'memorization', id: 'MEM1', reason: 'hiddenPhrases' },
      { entity: 'mindmap', id: 'MM_EMPTY', reason: 'mindmapSummary' },
    ]),
  )
  expect(issues.some((i) => i.id === 'MM_ROOT' && i.reason === 'mindmapSummary')).toBe(false)
  expect(issues.some((i) => i.id === 'MM_LINKED' && i.reason === 'mindmapSummary')).toBe(false)
})
