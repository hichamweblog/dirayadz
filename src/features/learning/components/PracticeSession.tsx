import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, inputClass, SectionTitle } from '#/components/ui/primitives'
import { type LearningSession, useLearningSession } from '../hooks/use-learning-session'
import { analyzeCommandVerb, defaultMethodologySteps } from '../logic/answering'
import { formatInteractiveModelSummary, isInteractiveMode } from '../logic/interactive-practice'
import {
  hasPositionalChoiceReference,
  shufflePracticeChoices,
  visiblePracticeChoices,
} from '../logic/practice-choices'
import { Attribution } from './Attribution'
import { PracticeInteractiveRenderer } from './interactive/PracticeInteractiveRenderer'
import { InlineFormattedText, ScripturalSourceCard } from './lesson/BookSegments'
import { OpenAnswerFeedback, SELF_ASSESSMENT_OPTIONS } from './OpenAnswerFeedback'
import { PracticeStartCard, type PracticeSummary } from './PracticeStartCard'
import { QuestionAnalysisCard } from './QuestionAnalysisCard'
import {
  GapNotice,
  SessionAlerts,
  SessionFinished,
  SessionHeader,
  SessionLoading,
} from './SessionShell'
import { ThumbZoneBar } from './ThumbZoneBar'

type Props = {
  unitId: string
  mode?: 'practice' | 'understanding'
  sectionId?: string | null
  initialSummary?: PracticeSummary | null
  onActiveItemChange?: (itemId: string | null) => void
}

/** جلسة تدريب مُدارة من الخادم: بطاقة بدء سريعة ثم وضع تركيز بسؤال واحد وتصحيح فوري. */
export function PracticeSession({
  unitId,
  mode = 'practice',
  sectionId = null,
  initialSummary = null,
  onActiveItemChange,
}: Props) {
  const [inFocusMode, setInFocusMode] = useState<boolean>(
    () => mode !== 'practice' || Boolean(sectionId),
  )
  const session = useLearningSession({
    unitId,
    mode,
    sectionId,
    autoStart: mode !== 'practice' || Boolean(sectionId),
  })
  const { item } = session
  const [choices, setChoices] = useState<{ id: string; body: string }[]>([])
  const heading = useRef<HTMLHeadingElement>(null)

  const currentItemId = item?.itemId ?? null
  const shuffledItemIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (typeof document === 'undefined' || mode !== 'practice' || !inFocusMode) return
    document.body.dataset.studyFocus = 'true'
    return () => {
      delete document.body.dataset.studyFocus
    }
  }, [inFocusMode, mode])

  useEffect(() => {
    onActiveItemChange?.(currentItemId)
  }, [currentItemId, onActiveItemChange])

  const currentPractice = item?.practice
  const visibleChoices = visiblePracticeChoices(currentItemId, shuffledItemIdRef.current, choices)

  useEffect(() => {
    if (
      !currentPractice ||
      !hasPositionalChoiceReference(session.revealed?.explanation) ||
      currentPractice.selectionMode === 'true_false'
    ) {
      return
    }
    // Legacy rationale like «الخيار الثاني» refers to authored order. Restore that
    // order only after reveal, so randomized answer positions never corrupt feedback.
    setChoices((current) =>
      current.every((choice, index) => choice.id === currentPractice.choices[index]?.id)
        ? current
        : currentPractice.choices,
    )
  }, [currentPractice, session.revealed?.explanation])

  useEffect(() => {
    if (!item?.practice || !currentItemId) return
    if (shuffledItemIdRef.current !== currentItemId) {
      shuffledItemIdRef.current = currentItemId
      setChoices(
        item.practice.selectionMode === 'true_false'
          ? item.practice.choices
          : shufflePracticeChoices(item.practice.choices),
      )
      heading.current?.focus({ preventScroll: true })
    }
  }, [currentItemId, item?.practice])

  if (!inFocusMode) {
    return (
      <PracticeStartCard
        summary={initialSummary}
        busy={session.loading || session.busy}
        errorText={session.errorText}
        onStart={async () => {
          const ok = await session.start({ retryWrong: false })
          if (ok) setInFocusMode(true)
        }}
        onRetryWrong={async () => {
          const ok = await session.start({ retryWrong: true })
          if (ok) setInFocusMode(true)
        }}
      />
    )
  }

  if (session.loading) return <SessionLoading />
  if (session.isContentGap && !session.payload)
    return <GapNotice session={session} unitId={unitId} />

  const finished = session.isFinished || (session.payload !== null && session.item === null)

  return (
    <div className="mx-auto max-w-[1080px] gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <Link
          className="study-focus-exit"
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'overview' }}
        >
          ← خروج من التدريب
        </Link>
        <SessionHeader session={session} />
        <SessionAlerts session={session} />
        {finished ? (
          <SessionFinished session={session} unitId={unitId} />
        ) : item?.practice ? (
          <PracticeQuestion
            session={session}
            item={item}
            choices={visibleChoices}
            heading={heading}
          />
        ) : null}
      </div>
      <aside className="mt-4 space-y-4 lg:mt-0">
        {item ? <QuestionAnalysisCard item={item} revealed={session.revealed} /> : null}
        <Card>
          <SectionTitle title="كيف تُصحَّح إجابتي؟" />
          <p className="text-[15px] leading-7 text-muted">
            {item?.practice?.selectionMode === 'open'
              ? 'بعد إرسال إجابتك قارنها بالنموذج والتعليل، ثم قيّمها بنفسك.'
              : 'بعد إرسال إجابتك يظهر التصحيح والتعليل مباشرةً.'}
          </p>
        </Card>
      </aside>
    </div>
  )
}

function PracticeQuestion(props: {
  session: LearningSession
  item: NonNullable<LearningSession['item']>
  choices: readonly { id: string; body: string }[]
  heading: React.RefObject<HTMLHeadingElement | null>
}) {
  const { session, item, choices, heading } = props
  const practice = item.practice
  if (!practice) return null

  const answered = session.submitted?.itemId === item.itemId ? session.submitted : null
  const isWritten = practice.selectionMode === 'open'
  const isFillBlank = practice.selectionMode === 'fill_blank'
  const isInteractive =
    isInteractiveMode(practice.selectionMode) && practice.interactionData !== null
  const isTrueFalse = practice.selectionMode === 'true_false'
  const isAnswered = answered !== null || item.answered
  const verbAnalysis = analyzeCommandVerb({ commandVerb: null, prompt: practice.prompt })
  const guidanceSteps =
    item.methodologySteps.length > 0 ? item.methodologySteps : defaultMethodologySteps(verbAnalysis)

  return (
    <section className="space-y-5 border-t-2 border-border pt-5">
      <h3 className="text-xl text-secondary" tabIndex={-1} ref={heading}>
        السؤال {item.ordinal + 1}
      </h3>
      <Attribution format={practice.selectionMode} />
      {!isAnswered && isWritten && item.guidance === 'guided' && guidanceSteps.length > 0 ? (
        <div className="space-y-1 rounded-control border-2 border-border bg-surface-soft p-3">
          <p className="text-base font-bold text-primary">منهجية الإجابة خطوة بخطوة</p>
          <ol className="list-decimal space-y-1 ps-5 text-[15px] leading-7 text-text">
            {guidanceSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ) : !isAnswered && isWritten && item.guidance === 'semi_guided' ? (
        <p className="rounded-control border-2 border-border bg-surface-tint/60 p-3 text-[15px] text-text">
          تلميح المرافقة: اعتمد أسلوب{' '}
          <b>{verbAnalysis.status === 'none' ? 'الإجابة المنظمة' : verbAnalysis.verb}</b> ثم تحقق من
          النموذج بعد الإرسال.
        </p>
      ) : null}

      {practice.sourceText && !practice.prompt.includes(practice.sourceText.body) ? (
        <ScripturalSourceCard source={practice.sourceText} />
      ) : null}
      <p className="lesson-prose">
        <InlineFormattedText text={practice.prompt} />
      </p>

      {isInteractive && practice.interactionData ? (
        <PracticeInteractiveRenderer
          interaction={practice.interactionData}
          rawAnswer={session.input.answer}
          disabled={session.busy || isAnswered}
          answerSpec={answered?.answerSpec ?? session.revealed?.answerSpec ?? null}
          onChange={(nextRawAnswer) => session.remember({ answer: nextRawAnswer, selected: [] })}
        />
      ) : isWritten ? (
        <label className="block">
          إجابتك
          <textarea
            value={session.input.answer}
            onChange={(event) => session.remember({ answer: event.target.value, selected: [] })}
            rows={5}
            maxLength={4000}
            disabled={session.busy || isAnswered}
            placeholder="اكتب إجابتك قبل الاطلاع على النموذج."
            className={`${inputClass} leading-8 disabled:bg-surface-soft`}
          />
        </label>
      ) : isFillBlank ? (
        <label className="block space-y-1.5">
          <span className="block text-base font-semibold text-muted">
            اكتب الكلمة أو العبارة المناسبة لإكمال الفراغ
          </span>
          <input
            type="text"
            value={session.input.answer}
            onChange={(event) => session.remember({ answer: event.target.value, selected: [] })}
            maxLength={300}
            disabled={session.busy || isAnswered}
            placeholder="أدخل الكلمة أو العبارة المطلوبة هنا..."
            className={`${inputClass} min-h-14 text-lg font-semibold disabled:bg-surface-soft`}
          />
        </label>
      ) : (
        <fieldset className="min-w-0 space-y-2" disabled={session.busy || isAnswered}>
          <legend className="mb-2 text-base text-muted">
            {isTrueFalse
              ? 'اختر صواب أم خطأ'
              : practice.selectionMode === 'multiple'
                ? 'اختر كل ما هو صحيح'
                : 'اختر إجابة واحدة'}
          </legend>
          <div className={isTrueFalse ? 'grid gap-3 sm:grid-cols-2' : 'space-y-2'}>
            {choices.map((choice, index) => {
              const selected = session.input.selected.includes(choice.id)
              const correct = answered?.correctChoiceIds.includes(choice.id)
              const wrong = answered !== null && selected && !correct
              const style = correct
                ? 'border-success bg-success-soft'
                : wrong
                  ? 'border-danger bg-danger-soft'
                  : selected
                    ? 'border-primary bg-surface-soft'
                    : 'border-control-border enabled:hover:border-primary enabled:hover:shadow-hard-sm'
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={`flex min-h-14 w-full items-center gap-3 rounded-control border-2 px-3 py-3 text-start ${style}`}
                  aria-pressed={selected}
                  onClick={() => session.toggleChoice(choice.id)}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-control border-2 border-current text-base font-bold"
                  >
                    {correct
                      ? '✓'
                      : wrong
                        ? '✕'
                        : isTrueFalse
                          ? choice.id === 'true'
                            ? 'ص'
                            : 'خ'
                          : index + 1}
                  </span>
                  <span className="min-w-0 font-semibold">
                    <InlineFormattedText text={choice.body} />
                    {correct || wrong ? (
                      <span
                        className={`block text-base ${correct ? 'text-success' : 'text-danger'}`}
                      >
                        {correct ? (selected ? 'اختيارك صحيح' : 'إجابة صحيحة') : 'اختيارك غير صحيح'}
                      </span>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {answered !== null ? (
        <AnsweredFeedback
          session={session}
          isWritten={isWritten}
          isFillBlank={isFillBlank}
          prompt={practice.prompt}
          interactionData={practice.interactionData}
          studentAnswer={session.input.answer || item.feedback?.studentAnswer || ''}
        />
      ) : item.answered ? (
        <ThumbZoneBar className="space-y-3 rounded-control border-2 border-border bg-surface-tint/40 p-4">
          <p className="text-base font-semibold text-muted">
            جارٍ استرجاع التصحيح والتعليل المحفوظ لهذه المحاولة…
          </p>
          <div className="flex flex-wrap gap-2">
            <Button tone="secondary" disabled={session.busy} onClick={() => void session.reveal()}>
              عرض التصحيح والنموذج
            </Button>
            <Button disabled={session.busy} onClick={() => void session.next('not_scored')}>
              السؤال التالي ←
            </Button>
          </div>
        </ThumbZoneBar>
      ) : (
        <ThumbZoneBar>
          <Button
            className="w-full"
            disabled={!session.canSubmit || session.busy}
            onClick={() => void session.submit()}
          >
            {session.busy ? 'جارٍ التصحيح…' : isWritten ? 'أرسل إجابتي' : 'تحقّق من الإجابة'}
          </Button>
        </ThumbZoneBar>
      )}

      {session.errorText && session.item ? <Alert tone="danger">{session.errorText}</Alert> : null}
    </section>
  )
}

function AnsweredFeedback({
  session,
  isWritten,
  isFillBlank,
  prompt,
  interactionData,
  studentAnswer,
}: {
  session: LearningSession
  isWritten: boolean
  isFillBlank: boolean
  prompt: string
  interactionData: NonNullable<LearningSession['item']>['practice'] extends infer P
    ? P extends { interactionData: infer D }
      ? D
      : null
    : null
  studentAnswer: string
}) {
  const result = session.submitted
  const revealed = session.revealed
  if (!result) return null
  const displayModelAnswer =
    isFillBlank && revealed?.modelAnswer
      ? revealed.modelAnswer
          .split('|')
          .map((part) => part.trim())
          .filter(Boolean)
          .join(' أو ')
      : revealed?.modelAnswer

  const interactiveSummary = formatInteractiveModelSummary(
    interactionData,
    result.answerSpec ?? revealed?.answerSpec ?? null,
  )

  return (
    <div
      className={`space-y-4 rounded-control border-2 p-4 ${
        isWritten
          ? 'border-border bg-surface-tint/40'
          : result.isCorrect
            ? 'border-success bg-success-soft/35'
            : 'border-danger bg-danger-soft/35'
      }`}
    >
      {isWritten ? (
        <p className="text-base font-semibold text-muted">
          قارن إجابتك بالنموذج، ثم حدّد تقييمك. لا يوجد تصحيح آلي للإجابات الكتابية.
        </p>
      ) : (
        <p
          className={`text-[18px] font-extrabold ${result.isCorrect ? 'text-success' : 'text-danger'}`}
        >
          {result.isCorrect ? '✓ إجابة صحيحة — أحسنت!' : '✕ إجابة غير صحيحة — راجع التصحيح:'}
        </p>
      )}

      {interactiveSummary.length > 0 && !result.isCorrect ? (
        <div className="space-y-1 rounded-control border border-border-soft bg-surface p-3">
          <p className="text-[14px] font-bold text-secondary">الربط الصحيح:</p>
          <ul className="space-y-1 text-[15px] leading-7 text-text">
            {interactiveSummary.map((line) => (
              <li key={line}>• {line}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {displayModelAnswer ? (
        <div>
          <p className="mb-1 text-base font-semibold text-muted">
            {isFillBlank ? 'الإجابة المقبولة لإكمال الفراغ' : 'الإجابة النموذجية'}
          </p>
          <p className="lesson-prose whitespace-pre-line">
            <InlineFormattedText text={displayModelAnswer} />
          </p>
        </div>
      ) : null}

      {revealed?.explanation ? (
        <div>
          <p className="mb-1 text-base font-semibold text-muted">التعليل المختصر</p>
          <p className="text-[16px] leading-8">
            <InlineFormattedText text={revealed.explanation} />
          </p>
        </div>
      ) : null}

      {isWritten ? (
        <OpenAnswerFeedback
          studentAnswer={studentAnswer}
          modelAnswer={revealed?.modelAnswer ?? result.modelAnswer}
          selfCheckCriteria={revealed?.selfCheckCriteria ?? result.selfCheckCriteria}
          commandVerb={null}
          prompt={prompt}
          selfAssessment={revealed?.selfAssessment ?? null}
        />
      ) : null}

      {isWritten ? (
        <div className="space-y-2">
          <p className="text-base font-semibold text-muted">تقييمك لإجابتك</p>
          <div className="flex flex-wrap gap-2">
            {SELF_ASSESSMENT_OPTIONS.map(([value, label]) => (
              <Button
                key={value}
                tone={revealed?.selfAssessment === value ? 'primary' : 'secondary'}
                disabled={session.busy}
                onClick={() => void session.assess(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          {revealed?.selfAssessment ? <Badge tone="success">سجّلنا تقييمك</Badge> : null}
        </div>
      ) : null}

      <ThumbZoneBar>
        <Button
          className="w-full"
          disabled={session.busy}
          onClick={() => void session.next('not_scored')}
        >
          السؤال التالي ←
        </Button>
      </ThumbZoneBar>
    </div>
  )
}
