import { Button } from '#/components/ui/primitives'
import {
  ELEMENT_TYPE_META,
  type LessonElementType,
} from '#/features/learning/logic/curriculum-model'

const GROUPS: Array<{ title: string; types: LessonElementType[] }> = [
  {
    title: 'التهيئة وبناء الفهم',
    types: ['starter', 'concept_definition', 'explanation', 'example'],
  },
  {
    title: 'النصوص الشرعية والاستنباط',
    types: ['scriptural_evidence', 'ruling_benefit'],
  },
  {
    title: 'التنظيم والربط والتثبيت',
    types: ['comparison', 'classification', 'summary', 'recall_check'],
  },
  {
    title: 'التطبيق ومنهجية البكالوريا',
    types: ['keywords_cue', 'applied_exercise', 'bac_methodology'],
  },
]

export function ElementLibraryPane({
  onSelectType,
  onClose,
}: {
  onSelectType: (type: LessonElementType) => void
  onClose?: () => void
}) {
  return (
    <div className="space-y-4 rounded-card border-2 border-text bg-surface p-4">
      <div className="flex items-center justify-between gap-2 border-b-2 border-border-soft pb-2">
        <div>
          <h2 className="text-[19px] font-extrabold text-primary">مكتبة العناصر التعليمية</h2>
          <p className="text-[15px] text-muted">
            اختر العنصر التربوي الملائم لطبيعة الفكرة في المرحلة النشطة.
          </p>
        </div>
        {onClose ? (
          <Button tone="ghost" onClick={onClose}>
            إغلاق
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map((group) => (
          <div key={group.title} className="space-y-2">
            <p className="text-[15px] font-extrabold text-secondary">{group.title}</p>
            <div className="space-y-2">
              {group.types.map((type) => {
                const desc = ELEMENT_TYPE_META[type]
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onSelectType(type)}
                    className="flex min-h-12 w-full flex-col items-start gap-0.5 rounded-control border-2 border-border bg-surface-soft/35 px-3.5 py-2.5 text-start transition hover:border-text hover:bg-surface-soft"
                  >
                    <span className="text-[16px] font-bold text-text">{desc.labelAr}</span>
                    <span className="text-[15px] text-muted">{desc.shortHintAr}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
