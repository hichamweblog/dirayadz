import type { CmsEntity } from '#/features/admin/logic/cms'
import type { StudioPayload, StudioUnitHeader } from '../hooks/useAuthoringStudio'
import type { CmsRow } from './cms/form-state'
import { AuthoringStudio } from './editor/AuthoringStudio'

export function UnitContentEditor({
  unit,
  sections,
  payload,
  initialEntity,
  initialItemId,
}: {
  unit: StudioUnitHeader
  sections: CmsRow[]
  payload: StudioPayload
  initialEntity?: CmsEntity | null
  initialItemId?: string | null
}) {
  return (
    <AuthoringStudio
      unit={unit}
      sections={sections}
      payload={payload}
      initialEntity={initialEntity}
      initialItemId={initialItemId}
    />
  )
}
