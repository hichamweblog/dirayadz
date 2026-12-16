import { useState } from 'react'
import { Badge, Button, Card } from '#/components/ui/primitives'
import { formatArabicDateTime } from '#/lib/dates'
import { previewRevisionFn } from '../../server/content.fns'
import type { CmsRow } from './form-state'

const TABLE_ARABIC: Record<string, string> = {
  unit_sections: 'محاور الدرس',
  lesson_stages: 'مراحل التعلم',
  lesson_blocks: 'عناصر الدرس',
  content_relations: 'الروابط العلمية',
  memorization_summaries: 'ملخصات الحفظ',
  content_tables: 'الجداول',
  distinction_tables: 'جداول الفروق',
  unit_rules: 'القواعد والأحكام',
  unit_benefits: 'الفوائد',
  religious_texts: 'النصوص الشرعية',
  mindmaps: 'بيانات الخريطة',
  mindmap_nodes: 'عقد الخريطة',
  flashcards: 'بطاقات المراجعة',
  practice_items: 'أسئلة التدريب',
  exam_questions: 'أسئلة الامتحان',
}

const ACTION_ARABIC: Record<string, string> = {
  create: 'إنشاء',
  update: 'تعديل',
  delete: 'حذف',
  restore: 'استعادة',
}

export function RevisionsDrawer({
  revisions,
  busy,
  onRestore,
  onClose,
}: {
  revisions: CmsRow[]
  busy: boolean
  onRestore: (revisionId: string) => Promise<void>
  onClose: () => void
}) {
  return (
    <Card className="space-y-3 border-2 border-primary/25 bg-surface-soft/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[19px] font-bold text-primary">سجل النسخ والاسترجاع</h2>
          <p className="text-[14px] text-muted">
            كل حفظ أو حذف يُسجّل تلقائياً لاسترجاع أي نسخة سابقة دون فقدان التاريخ.
          </p>
        </div>
        <Button size="sm" tone="ghost" onClick={onClose}>
          إغلاق
        </Button>
      </div>

      {revisions.length === 0 ? (
        <p className="text-[15px] text-muted">لا توجد نسخ محفوظة لهذه الوحدة بعد.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {revisions.map((revision) => {
            const revId = String(revision.id)
            const table = String(revision.entity_table ?? '')
            const action = String(revision.action ?? '')
            const createdAt = String(revision.created_at ?? '')
            return (
              <li
                key={revId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border-2 border-border bg-surface px-3 py-2 text-[15px]"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{TABLE_ARABIC[table] ?? table}</Badge>
                    <Badge>{ACTION_ARABIC[action] ?? action}</Badge>
                    <span className="font-semibold text-text">
                      <bdi dir="ltr">{String(revision.entity_id ?? '')}</bdi>
                    </span>
                  </div>
                  <p className="text-[13px] text-muted">
                    {createdAt ? formatArabicDateTime(createdAt) : ''}
                  </p>
                </div>
                <RevisionPreview id={revId} />
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={busy}
                  onClick={() => void onRestore(revId)}
                >
                  استرجاع النسخة
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function RevisionPreview({ id }: { id: string }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  async function toggle() {
    if (preview) {
      setPreview(null)
      return
    }
    setLoading(true)
    try {
      const result = await previewRevisionFn({ data: { revisionId: id } })
      setPreview(
        result.ok
          ? result.data.lines.join('\n\n') || 'لا تتوفر معاينة نصية لهذا النوع.'
          : result.message,
      )
    } catch {
      setPreview('تعذّر تحميل النسخة. أغلق المعاينة ثم أعد المحاولة.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <Button
        tone="ghost"
        disabled={loading}
        aria-expanded={!!preview}
        onClick={() => void toggle()}
      >
        {loading ? 'جارٍ التحميل…' : preview ? 'إغلاق المعاينة' : 'معاينة النص'}
      </Button>
      {preview && (
        <p className="basis-full whitespace-pre-wrap border-s-2 border-secondary ps-3 leading-9">
          {preview}
        </p>
      )}
    </>
  )
}
