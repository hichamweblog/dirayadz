import { Badge, Card, SectionTitle } from '#/components/ui/primitives'
import type { RevealedAnswer } from '../hooks/use-learning-session'
import {
  type AnswerShape,
  analyzeCommandVerb,
  GUIDANCE_LABELS,
  type VerbCapability,
} from '../logic/answering'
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

const CLASSIFICATION_LABELS: Record<string, string> = {
  conceptual_element: 'عنصر مفاهيمي',
  rule: 'قاعدة',
  evidence: 'دليل',
  term: 'مصطلح',
  method: 'منهج',
  objective: 'مقصد',
}

/**
 * بطاقة تحليل السؤال: لا تعرض حكماً إنشائياً، بل ما هو مسجّل فعلاً — أمر السؤال
 * المعجمي، خطوات المنهجية المعتمدة، العنصر المرجعي وعناصره الرسمية، ثم معايير
 * التصحيح بعد الكشف.
 */
export function QuestionAnalysisCard(props: {
  item: SessionItemView
  revealed: RevealedAnswer | null
}) {
  const { item, revealed } = props
  const prompt = item.practice?.prompt ?? item.exam?.prompt ?? ''
  const commandVerb = item.exam?.commandVerb ?? null
  const analysis = analyzeCommandVerb({
    commandVerb,
    prompt,
    methodologyTip: revealed?.methodologyTip ?? null,
  })
  const hasMethodology = item.methodologySteps.length > 0
  const hasRevealedCriteria = Boolean(revealed && revealed.selfCheckCriteria.length > 0)

  if (
    analysis.status === 'none' &&
    !hasMethodology &&
    !hasRevealedCriteria &&
    item.references.length === 0
  )
    return null

  return (
    <Card className="space-y-4">
      <SectionTitle title="تحليل السؤال منهجياً" />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={analysis.status === 'tagged' ? 'success' : 'neutral'}>
          {analysis.status === 'tagged'
            ? `أمر السؤال: ${analysis.verb}`
            : analysis.status === 'inferred'
              ? `أمر مُستنبط: ${analysis.verb}`
              : 'لا أمر محدد بعد'}
        </Badge>
        {analysis.status !== 'none' ? (
          <Badge tone="info">{CAPABILITY_LABELS[analysis.profile.capability]}</Badge>
        ) : null}
        {analysis.status !== 'none' ? (
          <Badge tone="neutral">مطلوب: {SHAPE_LABELS[analysis.profile.answerShape]}</Badge>
        ) : null}
        <Badge tone={item.guidance === 'independent' ? 'success' : 'info'}>
          {GUIDANCE_LABELS[item.guidance]}
        </Badge>
      </div>

      {analysis.status === 'inferred' ? (
        <p className="text-[15px] text-muted">
          لم يُصنَّف فعل الأمر في هذا السؤال يدوياً؛ استُنبط من أول النص. إن كان التصنيف غير دقيق فأبلغ
          عنه من زر «بلّغ عن محتوى».
        </p>
      ) : null}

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

      {item.references.length > 0 ? (
        <div className="space-y-3">
          <p className="text-base font-semibold text-muted">العنصر المرجعي</p>
          {item.references.map((node) => (
            <div key={node.id} className="rounded-control border-2 border-border p-3 space-y-2">
              <p className="text-[17px] font-semibold">
                {node.title ?? 'عنصر بلا عنوان'}
                {node.classification ? (
                  <span className="ms-2 text-[15px] font-normal text-muted">
                    {CLASSIFICATION_LABELS[node.classification] ?? node.classification}
                  </span>
                ) : null}
              </p>
              {node.coreSummary ? <InlineFormattedText text={node.coreSummary} /> : null}
              {node.officialElements.length > 0 ? (
                <ul className="space-y-1 text-[15px] text-muted">
                  {uniqueElements(node.officialElements).map((element) => (
                    <li key={`${element.label ?? '—'}|${element.detail ?? ''}`}>
                      <bdi dir="rtl">{element.label ?? '—'}</bdi>
                      {element.verification ? ` · ${element.verification}` : ''}
                    </li>
                  ))}
                </ul>
              ) : null}
              {node.approvalStatus && node.approvalStatus !== 'within_approved_scope' ? (
                <p className="text-[15px] text-warning">
                  هذا العنصر قيد التحقّق من الرجوع الرسمي؛ لا نعتمد عليه في الحكم.
                </p>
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
