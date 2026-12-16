import { Badge } from '#/components/ui/primitives'
import { evaluateOpenAnswerElements } from '../logic/answering'
import { InlineFormattedText } from './lesson/BookSegments'

export const SELF_ASSESSMENT_OPTIONS = [
  ['precise', 'أجبت بدقة'],
  ['incomplete', 'إجابتي ناقصة'],
  ['needs_review', 'أحتاج إلى مراجعة'],
] as const

/**
 * تغذية راجعة منهجية للإجابات الكتابية والمفتوحة بعد كشف النموذج:
 * تعرض معايير التصحيح المعتمدة، وترصد العناصر الغائبة أو الخارجة عن صيغة السؤال،
 * وتقدّم اقتراح تحسين مبنياً على النص المرجعي دون اختراع علامة رقمية.
 */
export function OpenAnswerFeedback(props: {
  studentAnswer: string
  modelAnswer: string | null
  selfCheckCriteria: readonly string[]
  commandVerb: string | null
  prompt: string
  selfAssessment: string | null
}) {
  const analysis = evaluateOpenAnswerElements(props)
  const criteria = [...new Set(props.selfCheckCriteria.map((c) => c.trim()).filter(Boolean))]

  if (
    criteria.length === 0 &&
    analysis.missingElements.length === 0 &&
    analysis.irrelevantWarnings.length === 0 &&
    analysis.improvementSuggestions.length === 0
  ) {
    return null
  }

  return (
    <div className="space-y-3 border-t border-border-soft pt-3">
      {criteria.length > 0 ? (
        <div className="space-y-1">
          <p className="text-base font-semibold text-muted">معايير التحقق من الإجابة</p>
          <ul className="list-disc space-y-1 ps-6 text-[16px] leading-8">
            {criteria.map((criterion) => (
              <li key={criterion}>
                <InlineFormattedText text={criterion} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {analysis.irrelevantWarnings.length > 0 ? (
        <div className="rounded-control border-2 border-warning bg-warning-soft p-3 space-y-1">
          <p className="text-base font-bold text-warning">تنبيه منهجي على صيغة الجواب</p>
          <ul className="list-disc space-y-1 ps-5 text-[15px] leading-7 text-text">
            {analysis.irrelevantWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {analysis.missingElements.length > 0 ? (
        <div className="rounded-control border-2 border-border bg-surface p-3 space-y-1">
          <div className="flex items-center gap-2">
            <Badge tone="info">مراجعة العناصر</Badge>
            <p className="text-base font-semibold text-text">نقاط لم تظهر بوضوح في إجابتك</p>
          </div>
          <ul className="list-disc space-y-1 ps-5 text-[15px] leading-7 text-muted">
            {analysis.missingElements.map((missing) => (
              <li key={missing}>
                <InlineFormattedText text={missing} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {analysis.improvementSuggestions.length > 0 ? (
        <div className="space-y-1">
          <p className="text-base font-semibold text-secondary">اقتراح التحسين</p>
          <ul className="list-disc space-y-1 ps-5 text-[15px] leading-7 text-text">
            {analysis.improvementSuggestions.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
