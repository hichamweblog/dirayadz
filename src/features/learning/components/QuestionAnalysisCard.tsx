import { Badge, Card, SectionTitle } from '#/components/ui/primitives'
import type { RevealedAnswer } from '../hooks/use-learning-session'
import { type AnswerShape, analyzeCommandVerb, type VerbCapability } from '../logic/answering'
import type { SessionItemView } from '../logic/session-view'
import { uniqueElements } from '../logic/session-view'
import { InlineFormattedText } from './lesson/BookSegments'

const CAPABILITY_LABELS: Record<VerbCapability, string> = {
  recall: 'استرجاع',
  understanding: 'فهم',
  application: 'تطبيق',
  analysis: 'تحليل',
}

const SHAPE_LABELS: Record<AnswerShape, string> = {
  list: 'عداد نقاط',
  definition: 'تعريف',
  explanation: 'شرح',
  reasoning: 'تعليل ودليل',
  evidence: 'استخراج من النص',
  comparison: 'مقابلة',
  classification: 'تصنيف',
  application: 'تطبيق على حالة',
  free: 'إجابة مفتوحة',
}

/**
 * بطاقة تحليل السؤال: لا تعرض حكماً إنشائياً، بل ما هو مسجّل فعلاً — أمر السؤال
 * المعجمي، خطوات المنهجية المعتمدة، العنصر المرجعي وعناصره الرسمية، ثم معايير
 * التصحيح بعد الكشف.
 */
export function QuestionAnalysisCard(props: {
  item: SessionItemView
  revealed: RevealedAnswer | null
  includeMethodology?: boolean
}) {
  const { item, revealed, includeMethodology = true } = props
  const prompt = item.practice?.prompt ?? item.exam?.prompt ?? ''
  const commandVerb = item.exam?.commandVerb ?? null
  const analysis = analyzeCommandVerb({
    commandVerb,
    prompt,
    methodologyTip: revealed?.methodologyTip ?? null,
  })
  const hasMethodology = includeMethodology && item.methodologySteps.length > 0
  const hasRevealedCriteria = Boolean(revealed && revealed.selfCheckCriteria.length > 0)
  const references = item.references.filter(
    (node) =>
      node.title ||
      node.coreSummary ||
      node.officialElements.some((element) => element.label || element.detail),
  )

  if (
    analysis.status === 'none' &&
    !hasMethodology &&
    !hasRevealedCriteria &&
    references.length === 0
  )
    return null

  return (
    <Card className="space-y-4">
      <SectionTitle title="تحليل السؤال منهجياً" />

      <div className="flex flex-wrap items-center gap-2">
        {analysis.status !== 'none' ? (
          <Badge tone="success">أمر السؤال: {analysis.verb}</Badge>
        ) : null}
        {analysis.status !== 'none' ? (
          <Badge tone="info">{CAPABILITY_LABELS[analysis.profile.capability]}</Badge>
        ) : null}
        {analysis.status !== 'none' ? (
          <Badge tone="neutral">مطلوب: {SHAPE_LABELS[analysis.profile.answerShape]}</Badge>
        ) : null}
      </div>

      {hasMethodology ? (
        <ol className="list-decimal space-y-1 ps-6 text-[16px] leading-8">
          {item.methodologySteps.map((step) => (
            <li key={step}>
              <InlineFormattedText text={step} />
            </li>
          ))}
        </ol>
      ) : revealed?.methodologyTip ? (
        <div className="rounded-control border-2 border-border bg-surface-soft p-3">
          <p className="mb-1 text-base font-semibold text-muted">تلميح منهجي</p>
          <InlineFormattedText text={revealed.methodologyTip} />
        </div>
      ) : null}

      {references.length > 0 ? (
        <div className="space-y-3">
          <p className="text-base font-semibold text-muted">العنصر المرجعي</p>
          {references.map((node) => (
            <div key={node.id} className="rounded-control border-2 border-border p-3 space-y-2">
              {node.title ? <p className="text-[17px] font-semibold">{node.title}</p> : null}
              {node.coreSummary ? <InlineFormattedText text={node.coreSummary} /> : null}
              {node.officialElements.some((element) => element.label || element.detail) ? (
                <ul className="space-y-1 text-[15px] text-muted">
                  {uniqueElements(node.officialElements)
                    .filter((element) => element.label || element.detail)
                    .map((element) => (
                      <li key={`${element.label ?? '—'}|${element.detail ?? ''}`}>
                        <bdi dir="rtl">{element.label ?? '—'}</bdi>
                        {element.detail ? ` — ${element.detail}` : ''}
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {revealed && revealed.selfCheckCriteria.length > 0 ? (
        <div className="space-y-2">
          <p className="text-base font-semibold text-muted">معايير التصحيح الذاتي</p>
          <ul className="list-disc space-y-1 ps-6 text-[16px] leading-8">
            {[...new Set(revealed.selfCheckCriteria)].map((criterion) => (
              <li key={criterion}>
                <InlineFormattedText text={criterion} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}
