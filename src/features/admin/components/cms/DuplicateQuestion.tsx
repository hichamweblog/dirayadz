import { useContext } from 'react'
import { Button } from '#/components/ui/primitives'
import { DraftContext } from '../../hooks/use-editor-drafts'
import { duplicateQuestion } from '../../logic/editor'
import type { FormState } from './form-state'

export function DuplicateQuestion({
  entity,
  values,
  position,
  onOpen,
}: {
  entity: 'practice' | 'exam_question'
  values: FormState
  position: number
  onOpen: () => void
}) {
  const store = useContext(DraftContext)
  const key = `${entity}:new`
  const existing = store?.drafts.has(key)
  return (
    <Button
      tone="ghost"
      onClick={() => {
        if (!existing) store?.write(key, duplicateQuestion(values, position))
        onOpen()
      }}
    >
      {existing ? 'متابعة المسودة غير المحفوظة' : 'نسخ كسؤال جديد'}
    </Button>
  )
}
