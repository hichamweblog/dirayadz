import { expect, it, vi } from 'vite-plus/test'
import { readDraft, saveDraft } from './draft'
import { buildBookElements, pickInitialElementIndex } from './lesson-elements'

it('resumes by stable section id, falling back to the first unread section after removal', () => {
  const elements = buildBookElements({
    sections: ['a', 'b', 'c'].map((id) => ({ id, title: id, intro: null })),
    blocks: [],
    memorization: [],
    tables: [],
    distinctionTables: [],
    rules: [],
    benefits: [],
    texts: [],
  })
  expect(pickInitialElementIndex(elements, ['a'], null, 'c')).toBe(2)
  expect(pickInitialElementIndex(elements, ['a'], null, 'removed')).toBe(1)
})
it('keeps drafts separate by student and season and clears only the submitted one', () => {
  const data = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: data.get.bind(data),
    setItem: data.set.bind(data),
    removeItem: data.delete.bind(data),
  })
  try {
    const draft = { answer: 'مسودة', selected: [], key: crypto.randomUUID(), previous: null }
    saveDraft('a:1', 'x', draft)
    expect(readDraft('a:2', 'x')).toBeNull()
    expect(readDraft('b:1', 'x')).toBeNull()
    expect(readDraft('a:1', 'x')).toEqual(draft)
    saveDraft('a:1', 'x', null)
    expect(readDraft('a:1', 'x')).toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})
