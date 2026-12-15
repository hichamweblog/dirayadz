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
