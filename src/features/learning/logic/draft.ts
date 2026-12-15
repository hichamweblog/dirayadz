import { z } from 'zod'

const schema = z.object({
  answer: z.string().max(4000),
  selected: z.array(z.string()),
  key: z.string().uuid(),
  previous: z.string().nullable(),
})
export type Draft = z.infer<typeof schema>

export function readDraft(scope: string, id: string) {
  try {
    const data = schema.safeParse(JSON.parse(sessionStorage.getItem(`${scope}:${id}`) ?? 'null'))
    return data.success ? data.data : null
  } catch {
    return null
  }
}
export function saveDraft(scope: string, id: string, draft: Draft | null) {
  try {
    const key = `${scope}:${id}`
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft))
    else sessionStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
