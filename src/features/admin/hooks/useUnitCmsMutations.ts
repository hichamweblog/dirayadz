import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { tableValues } from '#/features/admin/components/cms/form-state'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  deleteContentFn,
  restoreRevisionFn,
  saveContentFn,
  saveMindmapMetaFn,
} from '#/features/admin/server/content.fns'

export function useUnitCmsMutations(
  unitId: string,
  clearDraftKey: (key: string) => void,
  expectedUpdatedAt?: (key: string) => string | null,
) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function clearMessages() {
    setError(null)
    setNotice(null)
  }

  async function reportActionResult(
    result: { ok: boolean; message?: string },
    successMessage?: string,
  ): Promise<boolean> {
    setBusy(false)
    if (!result.ok) {
      setError(result.message ?? 'تعذّر تنفيذ العملية.')
      return false
    }
    if (successMessage) setNotice(successMessage)
    await router.invalidate()
    return true
  }

  async function saveEntity(
    entity: CmsEntity,
    id: string | null,
    values: Record<string, unknown>,
  ): Promise<string | null> {
    setBusy(true)
    clearMessages()
    const key = `${entity}:${id ?? 'new'}`
    try {
      const prepared =
        entity === 'content_table' || entity === 'distinction_table' ? tableValues(values) : values
      const result = await saveContentFn({
        data: {
          entity,
          unitId,
          id,
          values: prepared,
          expectedUpdatedAt: id ? (expectedUpdatedAt?.(key) ?? null) : null,
        },
      })
      if (!result.ok) {
        setError(result.message)
        return null
      }
      clearDraftKey(key)
      setNotice(
        values.status === 'draft'
          ? 'حُفظت المسودة. لن تظهر للطلاب قبل النشر.'
          : 'تم الحفظ وتوثيق نسخة قابلة للاسترجاع.',
      )
      try {
        await router.invalidate()
      } catch {
        setError('حُفظ العنصر ولكن تعذّر تحديث المعاينة. حدّث الصفحة قبل أي تعديل آخر.')
      }
      return result.data.id
    } catch {
      setError('تعذّر الحفظ الآن. تحقق من الاتصال وحالة الأمان ثم أعد المحاولة.')
      return null
    } finally {
      setBusy(false)
    }
  }

  async function deleteEntity(entity: CmsEntity, id: string): Promise<boolean> {
    if (!window.confirm('سيتم الحذف الناعم للعنصر (يمكن استعادته من سجل النسخ). متابعة؟')) {
      return false
    }
    setBusy(true)
    clearMessages()
    try {
      const result = await deleteContentFn({ data: { entity, id } })
      if (result.ok) clearDraftKey(`${entity}:${id}`)
      return await reportActionResult(result, 'تم الحذف الناعم للعنصر.')
    } catch {
      setBusy(false)
      setError('تعذّر حذف العنصر الآن.')
      return false
    }
  }

  async function restoreRevision(revisionId: string): Promise<boolean> {
    if (!window.confirm('ستُستعاد هذه النسخة للمحتوى المحدد. متابعة؟')) return false
    setBusy(true)
    clearMessages()
    try {
      const result = await restoreRevisionFn({ data: { revisionId } })
      return await reportActionResult(result, 'تمت استعادة النسخة المحددة.')
    } catch {
      setBusy(false)
      setError('تعذرت استعادة النسخة الآن.')
      return false
    }
  }

  async function saveMindmapMeta(data: {
    title: string
    rootTitle: string
    mapType: string | null
  }): Promise<boolean> {
    setBusy(true)
    clearMessages()
    try {
      const result = await saveMindmapMetaFn({
        data: {
          unitId,
          ...data,
          expectedUpdatedAt: expectedUpdatedAt?.('mindmap_meta') ?? null,
        },
      })
      if (result.ok) clearDraftKey('mindmap_meta')
      return await reportActionResult(result, 'تم تحديث عنوان وجذر الخريطة الذهنية.')
    } catch {
      setBusy(false)
      setError('تعذّر تحديث بيانات الخريطة.')
      return false
    }
  }

  return {
    busy,
    setBusy,
    error,
    setError,
    notice,
    setNotice,
    clearMessages,
    reportActionResult,
    saveEntity,
    deleteEntity,
    restoreRevision,
    saveMindmapMeta,
  }
}
