import { useState } from 'react'
import { Badge, Button, Card } from '#/components/ui/primitives'
import {
  ELEMENT_TYPE_META,
  PEDAGOGICAL_FOCUS_LABELS,
  type PedagogicalFocus,
} from '#/features/learning/logic/curriculum-model'
import type { StructuredLessonElement } from '#/features/learning/logic/legacy-adapter'
import { BookSegments, InlineFormattedText, ScripturalSourceCard } from './BookSegments'
import { LessonContentTableCard } from './LessonTablesSection'

const FOCUS_STYLE: Record<PedagogicalFocus, string> = {
  memorize: 'border-text bg-accent-yellow text-text',
  understand: 'border-text bg-surface-soft text-text',
  deduce: 'border-text bg-secondary-soft text-text',
}

export function StageElementCard({
  element,
  showDraftBadge = false,
}: {
  element: StructuredLessonElement
  showDraftBadge?: boolean
}) {
  const [revealAnswer, setRevealAnswer] = useState(false)
  const meta = element.metadata
  const descriptor = ELEMENT_TYPE_META[element.elementType]

  return (
    <Card className="@container min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{descriptor.labelAr}</Badge>
          <span
            className={`inline-flex items-center rounded-full border-2 px-3 py-0.5 text-[15px] font-bold ${FOCUS_STYLE[element.pedagogicalFocus]}`}
          >
            {PEDAGOGICAL_FOCUS_LABELS[element.pedagogicalFocus]}
          </span>
          {showDraftBadge && element.status !== 'published' ? (
            <Badge tone="warning">
              {element.status === 'in_review' ? 'قيد المراجعة' : 'مسودة — لا يظهر للطالب'}
            </Badge>
          ) : null}
        </div>
        {element.originSource === 'ai_suggested' ? (
          <span className="text-[15px] font-semibold text-muted">اقتراح تربوي مُراجع</span>
        ) : null}
      </div>

      {element.title && element.elementType !== 'scriptural_evidence' ? (
        <h3 className="text-[22px] font-extrabold text-primary">{element.title}</h3>
      ) : null}

      {element.elementType === 'scriptural_evidence' ? (
        <ScripturalEvidenceView element={element} />
      ) : element.elementType === 'comparison' && meta.headers?.length && meta.rows?.length ? (
        <div className="space-y-3">
          <LessonContentTableCard
            table={{
              id: element.id,
              sectionId: element.sectionId,
              tableType: 'comparison_matrix',
              title: element.title ?? 'جدول مقارنة وتمييز',
              header: meta.headers,
              rows: meta.rows,
              isComparison: true,
            }}
          />
          {meta.goldenRule ? (
            <div className="rounded-control border-2 border-text bg-accent-yellow px-4 py-3 text-[17px] font-semibold leading-8 text-text">
              <strong className="font-extrabold">القاعدة الذهبية: </strong>
              {meta.goldenRule}
            </div>
          ) : null}
        </div>
      ) : element.elementType === 'recall_check' ? (
        <div className="space-y-3 rounded-control border-2 border-text bg-surface-soft/50 p-4">
          <p className="text-[19px] font-bold text-text">{meta.prompt ?? element.body}</p>
          <Button
            tone={revealAnswer ? 'ghost' : 'secondary'}
            onClick={() => setRevealAnswer((prev) => !prev)}
          >
            {revealAnswer ? 'إخفاء الإجابة' : 'كشف الإجابة والتحقق'}
          </Button>
          {revealAnswer ? (
            <div className="rounded-control border-2 border-success bg-success-soft p-3.5 text-[18px] leading-8 text-text">
              {meta.expectedAnswer || element.body}
            </div>
          ) : null}
        </div>
      ) : (
        <StandardPedagogicalBody element={element} />
      )}
    </Card>
  )
}

function ScripturalEvidenceView({ element }: { element: StructuredLessonElement }) {
  const meta = element.metadata
  const text = element.linkedText
  return (
    <div className="space-y-3">
      {text ? (
        <ScripturalSourceCard source={text} />
      ) : (
        <div className="rounded-card border-2 border-border bg-surface-tint/60 p-4 text-[21px] leading-[2] text-text">
          <InlineFormattedText text={element.body} />
        </div>
      )}
      {meta.inferenceAspect ? (
        <div className="rounded-control border-2 border-text bg-surface-soft px-4 py-3 text-[17px] leading-8 text-text">
          <p className="font-extrabold text-primary">وجه الاستدلال من النص:</p>
          <p className="mt-1">{meta.inferenceAspect}</p>
        </div>
      ) : null}
      {meta.keywords?.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[16px] font-bold text-secondary">كلمات مفتاحية في السند:</span>
          {meta.keywords.map((kw) => (
            <span
              key={kw}
              className="rounded-full border-2 border-text bg-secondary-soft px-3 py-0.5 text-[15px] font-semibold text-text"
            >
              {kw}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function StandardPedagogicalBody({ element }: { element: StructuredLessonElement }) {
  const meta = element.metadata
  return (
    <div className="space-y-3.5">
      {meta.question ? (
        <div className="rounded-control border-2 border-text bg-accent-yellow px-4 py-3 text-[19px] font-bold leading-8 text-text">
          {meta.question}
        </div>
      ) : null}
      {meta.linguisticMeaning || meta.technicalDefinition ? (
        <div className="grid gap-3 @lg:grid-cols-2">
          {meta.linguisticMeaning ? (
            <div className="rounded-control border-2 border-text bg-surface-tint px-4 py-3">
              <p className="text-[16px] font-extrabold text-secondary">المعنى اللغوي</p>
              <p className="mt-1 text-[18px] leading-8 text-text">{meta.linguisticMeaning}</p>
            </div>
          ) : null}
          {meta.technicalDefinition ? (
            <div className="rounded-control border-2 border-text bg-surface-soft px-4 py-3">
              <p className="text-[16px] font-extrabold text-primary">المعنى الاصطلاحي المعتمد</p>
              <p className="mt-1 text-[18px] leading-8 text-text">{meta.technicalDefinition}</p>
            </div>
          ) : null}
        </div>
      ) : null}
      {element.body.trim().length > 0 ? (
        <BookSegments body={element.body} leadingHeadingToSkip={element.title} />
      ) : null}
      {meta.simplifiedExplanation ? (
        <div className="rounded-control border-2 border-text bg-surface-soft px-4 py-3 text-[18px] leading-8 text-text">
          <p className="text-[16px] font-extrabold text-primary">كيف يفهمها الطالب؟</p>
          <p className="mt-1">{meta.simplifiedExplanation}</p>
        </div>
      ) : null}
      {meta.methodologyTip ? (
        <div className="rounded-control border-2 border-text bg-secondary-soft px-4 py-3 text-[17px] leading-8 text-text">
          <p className="font-extrabold text-secondary">منهجية الإجابة الكاملة:</p>
          <p className="mt-1">{meta.methodologyTip}</p>
        </div>
      ) : null}
      {meta.commonMistake ? (
        <div className="rounded-control border-2 border-danger bg-danger-soft px-4 py-3 text-[17px] leading-8 text-text">
          <p className="font-extrabold text-danger">تنبيه خطأ شائع:</p>
          <p className="mt-1">{meta.commonMistake}</p>
        </div>
      ) : null}
    </div>
  )
}
