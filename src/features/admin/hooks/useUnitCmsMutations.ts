import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { tableValues } from '#/features/admin/components/cms/form-state'
import type { CmsEntity } from '#/features/admin/logic/cms'
import {
  deleteContentFn,
  reorderContentFn,
  restoreRevisionFn,
  saveContentFn,
  saveMindmapMetaFn,
  saveUnitPedagogyFn,
  setEntityVisibilityFn,
} from '#/features/admin/server/content.fns'
import { saveUnitVideoFn } from '#/features/admin/server/settings.fns'
import type { UnitArchetype } from '#/features/learning/logic/curriculum-model'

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
          : values.status === 'in_review'
            ? 'أُرسل العنصر إلى المراجعة. لن يظهر للطلاب قبل النشر.'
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

  async function deleteEntity(
    entity: CmsEntity,
    id: string,
    confirmMessage?: string,
  ): Promise<boolean> {
    if (
      !window.confirm(
        confirmMessage ?? 'سيتم الحذف الناعم للعنصر (يمكن استعادته من سجل النسخ). متابعة؟',
      )
    ) {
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

  async function toggleEntityVisibility(
    entity: CmsEntity,
    id: string,
    visible: boolean,
    scope: 'default' | 'lesson' | 'memorize' = 'default',
  ): Promise<boolean> {
    setBusy(true)
    clearMessages()
    try {
      const result = await setEntityVisibilityFn({ data: { entity, id, scope, visible } })
      if (!result.ok) {
        setBusy(false)
        setError(
          result.message === 'بيانات الإدخال غير مكتملة أو غير صالحة.' && visible
            ? 'تعذّر إظهار السؤال للطلاب قبل إكمال مفتاح الإجابة أو الإجابة النموذجية.'
            : result.message,
        )
        return false
      }
      const successMsg =
        entity === 'memorization' && scope === 'lesson'
          ? visible
            ? 'تم إظهار العنصر في «الشرح» (1. افهم).'
            : 'تم إخفاء العنصر من «الشرح» (1. افهم) وبقي محفوظاً وظاهراً في «الملخص» (2. احفظ).'
          : entity === 'memorization' && scope === 'memorize'
            ? visible
              ? 'تم إظهار العنصر في «الملخص» (2. احفظ).'
              : 'تم إخفاء العنصر من «الملخص» (2. احفظ).'
            : visible
              ? 'تم إظهار العنصر للطلاب.'
              : 'تم إخفاء العنصر عن الطلاب (يمكنك إظهاره مجدداً في أي وقت).'
      return await reportActionResult({ ok: true }, successMsg)
    } catch {
      setBusy(false)
      setError('تعذّر تحديث حالة الظهور الآن.')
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

  async function reorderEntities(
    entity: 'section' | 'lesson_stage' | 'lesson_block' | 'memorization' | 'flashcard',
    orderedIds: string[],
  ): Promise<boolean> {
    if (orderedIds.length === 0) return true
    setBusy(true)
    clearMessages()
    try {
      const result = await reorderContentFn({
        data: { unitId, entity, orderedIds },
      })
      return await reportActionResult(result, 'تم حفظ الترتيب الجديد.')
    } catch {
      setBusy(false)
      setError('تعذّر حفظ الترتيب الجديد الآن.')
      return false
    }
  }

  async function saveUnitPedagogy(archetype: UnitArchetype): Promise<boolean> {
    setBusy(true)
    clearMessages()
    try {
      const result = await saveUnitPedagogyFn({
        data: {
          unitId,
          unitArchetype: archetype,
          expectedUpdatedAt: expectedUpdatedAt?.('meta') ?? null,
        },
      })
      return await reportActionResult(result, 'تم تحديث النمط التعليمي للوحدة.')
    } catch {
      setBusy(false)
      setError('تعذّر تحديث النمط التعليمي (تأكد من تفعيل هجرة قاعدة البيانات أولاً).')
      return false
    }
  }

  async function saveUnitVideo(videoUrl: string | null): Promise<boolean> {
    setBusy(true)
    clearMessages()
    try {
      const result = await saveUnitVideoFn({
        data: {
          unitId,
          videoUrl,
          expectedUpdatedAt: expectedUpdatedAt?.('meta') ?? null,
        },
      })
      return await reportActionResult(
        result,
        videoUrl ? 'تم حفظ رابط فيديو الدرس بنجاح.' : 'تمت إزالة رابط فيديو الدرس.',
      )
    } catch {
      setBusy(false)
      setError('تعذّر حفظ رابط الفيديو الآن. تأكد من بدء الرابط بـ https://.')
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
    toggleEntityVisibility,
    restoreRevision,
    saveMindmapMeta,
    reorderEntities,
    saveUnitPedagogy,
    saveUnitVideo,
  }
}
