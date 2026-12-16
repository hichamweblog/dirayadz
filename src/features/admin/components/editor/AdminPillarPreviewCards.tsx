import { useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState } from '#/components/ui/primitives'
import { PracticeInteractiveRenderer } from '#/features/learning/components/interactive/PracticeInteractiveRenderer'
import {
  InlineFormattedText,
  ScripturalSourceCard,
} from '#/features/learning/components/lesson/BookSegments'
import {
  formatInteractiveModelSummary,
  isInteractiveMode,
  type PracticeAnswerSpec,
  type PracticeInteractionData,
  type PracticeSelectionMode,
  SELECTION_MODE_LABELS,
} from '#/features/learning/logic/interactive-practice'
import type { ReligiousText } from '#/features/learning/server/lesson.fns'

export type AdminPracticePreviewItem = {
  id: string
  selectionMode: PracticeSelectionMode
  prompt: string
  sourceText: ReligiousText | null
  choices: Array<{ id: string; body: string }>
  correctChoiceIds: string[]
  modelAnswer: string
  explanation: string
  interactionData: PracticeInteractionData | null
  answerSpec: PracticeAnswerSpec | null
}

export type AdminExamPreviewItem = {
  id: string
  kind: string
  year: number | null
  topic: string | null
  passage: string | null
  prompt: string
  methodologyTip: string | null
  sourceText: ReligiousText | null
  subQuestions: Array<{
    id: string
    label: string
    commandVerb: string | null
    prompt: string
    modelAnswer: string
    criteria: string[]
  }>
}

export function AdminPracticePreview({ items }: { items: AdminPracticePreviewItem[] }) {
  const [index, setIndex] = useState(0)
  const [rawAnswer, setRawAnswer] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [revealed, setRevealed] = useState(false)

  if (items.length === 0) {
    return (
      <EmptyState
        title="لا توجد أسئلة تدريب في هذه الوحدة"
        description="أضف أسئلة من تبويب «3. تدرب» لمعاينتها كما تظهر للطالب."
      />
    )
  }

  const safeIdx = Math.min(index, items.length - 1)
  const current = items[safeIdx]
  if (!current) return null

  const switchTo = (nextIdx: number) => {
    setIndex(nextIdx)
    setRawAnswer('')
    setSelected([])
    setRevealed(false)
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="info">
          3. تدرب — معاينة الطالب ({safeIdx + 1}/{items.length})
        </Badge>
        <Badge tone="neutral">{SELECTION_MODE_LABELS[current.selectionMode]}</Badge>
      </div>

      <Card className="space-y-4 border-2 border-text p-4 shadow-hard-sm">
        {current.sourceText ? <ScripturalSourceCard source={current.sourceText} /> : null}
        <p className="lesson-prose text-[19px]">
          <InlineFormattedText text={current.prompt} />
        </p>

        {isInteractiveMode(current.selectionMode) && current.interactionData ? (
          <PracticeInteractiveRenderer
            interaction={current.interactionData}
            rawAnswer={rawAnswer}
            disabled={revealed}
            answerSpec={revealed ? current.answerSpec : null}
            onChange={setRawAnswer}
          />
        ) : current.selectionMode === 'fill_blank' || current.selectionMode === 'open' ? (
          <p className="rounded-control border-2 border-dashed border-border bg-surface-tint p-3 text-[15px] text-muted">
            يُدخل الطالب إجابته هنا ثم يطابقها مع النموذج.
          </p>
        ) : (
          <div className="space-y-2">
            {current.choices.map((c) => {
              const active = selected.includes(c.id)
              const isCorrect = revealed && current.correctChoiceIds.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={revealed}
                  onClick={() =>
                    setSelected(
                      current.selectionMode === 'multiple'
                        ? active
                          ? selected.filter((x) => x !== c.id)
                          : [...selected, c.id]
                        : [c.id],
                    )
                  }
                  className={`flex min-h-14 w-full items-center gap-3 rounded-control border-2 px-3.5 py-2 text-start text-[16px] font-semibold ${
                    isCorrect
                      ? 'border-success bg-success-soft text-success'
                      : active
                        ? 'border-primary bg-surface-soft text-primary'
                        : 'border-control-border bg-surface text-text'
                  }`}
                >
                  <span>{c.body}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-3">
          <Button size="sm" tone="secondary" onClick={() => setRevealed((v) => !v)}>
            {revealed ? 'إخفاء الحل والتعليل' : 'معاينة التصحيح والتعليل'}
          </Button>
          <div className="flex gap-2">
            <Button
              size="sm"
              tone="ghost"
              disabled={safeIdx === 0}
              onClick={() => switchTo(safeIdx - 1)}
            >
              السابق
            </Button>
            <Button
              size="sm"
              tone="ghost"
              disabled={safeIdx >= items.length - 1}
              onClick={() => switchTo(safeIdx + 1)}
            >
              التالي
            </Button>
          </div>
        </div>

        {revealed ? (
          <Alert tone="info" title="التعليل والإجابة المعتمدة">
            {current.interactionData && current.answerSpec ? (
              <ul className="mb-2 space-y-1 text-[15px]">
                {formatInteractiveModelSummary(current.interactionData, current.answerSpec).map(
                  (line) => (
                    <li key={line}>• {line}</li>
                  ),
                )}
              </ul>
            ) : current.modelAnswer ? (
              <p className="mb-2 font-bold">{current.modelAnswer}</p>
            ) : null}
            <p>{current.explanation || 'لم يُكتب تعليل بعد لهذا السؤال.'}</p>
          </Alert>
        ) : null}
      </Card>
    </div>
  )
}

export function AdminExamPreview({ items }: { items: AdminExamPreviewItem[] }) {
  const [index, setIndex] = useState(0)
  const [draft, setDraft] = useState('')
  const [revealed, setRevealed] = useState(false)

  if (items.length === 0) {
    return (
      <EmptyState
        title="لا توجد أسئلة امتحان في هذه الوحدة"
        description="أضف أسئلة من تبويب «4. أجب بمنهجية» لمعاينتها هنا."
      />
    )
  }

  const safeIdx = Math.min(index, items.length - 1)
  const current = items[safeIdx]
  if (!current) return null

  const switchTo = (nextIdx: number) => {
    setIndex(nextIdx)
    setDraft('')
    setRevealed(false)
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="info">
          4. أجب بمنهجية — معاينة الطالب ({safeIdx + 1}/{items.length})
        </Badge>
        {current.year ? <Badge>{current.year}</Badge> : null}
      </div>

      <Card className="space-y-4 border-2 border-text p-4 shadow-hard-sm">
        {current.sourceText ? <ScripturalSourceCard source={current.sourceText} /> : null}
        {current.passage ? (
          <div className="rounded-control border-2 border-border bg-surface-soft p-3 text-[17px] leading-8">
            <InlineFormattedText text={current.passage} />
          </div>
        ) : null}
        <p className="text-[19px] font-semibold text-text">
          <InlineFormattedText text={current.prompt} />
        </p>

        <ol className="space-y-2 border-s-2 border-primary ps-3">
          {current.subQuestions.map((sub) => (
            <li key={sub.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge>{sub.label}</Badge>
                {sub.commandVerb ? <Badge tone="info">{sub.commandVerb}</Badge> : null}
              </div>
              <p className="text-[17px] leading-7">
                <InlineFormattedText text={sub.prompt} />
              </p>
            </li>
          ))}
        </ol>

        <textarea
          rows={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="مساحة الإجابة الموحّدة للطالب (تشمل جميع الأجزاء)..."
          className="w-full rounded-control border-2 border-control-border bg-surface p-3 text-[16px]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" tone="secondary" onClick={() => setRevealed((v) => !v)}>
            {revealed ? 'إخفاء الإجابة النموذجية' : 'كشف الإجابة النموذجية والتنبيه المنهجي'}
          </Button>
          <div className="flex gap-2">
            <Button
              size="sm"
              tone="ghost"
              disabled={safeIdx === 0}
              onClick={() => switchTo(safeIdx - 1)}
            >
              السابق
            </Button>
            <Button
              size="sm"
              tone="ghost"
              disabled={safeIdx >= items.length - 1}
              onClick={() => switchTo(safeIdx + 1)}
            >
              التالي
            </Button>
          </div>
        </div>

        {revealed ? (
          <div className="space-y-3 border-t border-border-soft pt-3">
            {current.methodologyTip ? (
              <Alert tone="warning" title="تنبيه منهجي">
                <InlineFormattedText text={current.methodologyTip} />
              </Alert>
            ) : (
              <Alert tone="warning" title="تنبيه منهجي مفقود">
                يُنصح بإضافة تنبيه منهجي يوجّه الطالب عند صياغة الجواب.
              </Alert>
            )}
            {current.subQuestions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-control border-2 border-border bg-surface-soft p-3 space-y-1"
              >
                <p className="font-bold text-primary">نموذج ({sub.label}):</p>
                <p className="text-[16px] leading-7 whitespace-pre-line">
                  {sub.modelAnswer || '—'}
                </p>
                {sub.criteria.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {sub.criteria.map((c) => (
                      <Badge key={c}>{c}</Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  )
}
