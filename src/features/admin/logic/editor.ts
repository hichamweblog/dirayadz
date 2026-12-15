import type { FormState } from '../components/cms/form-state'

export function duplicateQuestion(values: FormState, position: number): FormState {
  const copy = structuredClone(values)
  delete copy.id
  if (Array.isArray(copy.subQuestions)) {
    copy.subQuestions = copy.subQuestions.map((part) => ({
      ...part,
      id: null,
      uid: crypto.randomUUID(),
    }))
    copy.kind = 'suggested'
    copy.year = null
  }
  return { ...copy, status: 'draft', position }
}
