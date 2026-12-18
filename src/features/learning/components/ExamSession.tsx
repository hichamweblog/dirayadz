import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, inputClass } from '#/components/ui/primitives'
import { useLearningSession } from '../hooks/use-learning-session'
import { analyzeCommandVerb, buildExamGuidanceSections } from '../logic/answering'
import { Attribution } from './Attribution'
import { InlineFormattedText } from './lesson/BookSegments'
import { OpenAnswerFeedback, SELF_ASSESSMENT_OPTIONS } from './OpenAnswerFeedback'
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
  sectionId?: string | null
  onActiveItemChange?: (itemId: string | null) => void
}

type Step = 'answer' | 'reveal' | 'assess'

/**
 * جلسة البكالوريا: تدرّج المرافقة (موجّه -> شبه موجّه -> مستقل)، الكتابة على
 * ورقة الإجابة أولاً، ثم التأكيد، ثم الكشف والمقارنة والتقييم الذاتي.
 */
export function ExamSession({ unitId, sectionId = null, onActiveItemChange }: Props) {
  const session = useLearningSession({ unitId, mode: 'exam', sectionId })
  const { item } = session
  const [confirmed, setConfirmed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const currentItemId = item?.itemId ?? null

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.body.dataset.studyFocus = 'true'
    return () => {
      delete document.body.dataset.studyFocus
    }
  }, [])

  useEffect(() => {
    onActiveItemChange?.(currentItemId)
  }, [currentItemId, onActiveItemChange])

  useEffect(() => {
    if (!currentItemId) return
    setConfirmed(false)
    heading.current?.focus({ preventScroll: true })
  }, [currentItemId])

  // المرحلة مشتقّة من الحالة المحفوظة: تعمل أيضاً بعد تحديث الصفحة.
  const attemptId = session.submitted?.attemptId || item?.feedback?.attemptId || null
  const step: Step =
    session.revealed !== null || item?.feedback?.revealed
      ? 'assess'
      : attemptId !== null
        ? 'reveal'
        : 'answer'

  if (session.loading) return <SessionLoading />
  if (session.isContentGap && !session.payload)
    return <GapNotice session={session} unitId={unitId} />

  const finished = session.isFinished || (session.payload !== null && session.item === null)
  const primarySubQuestion = item?.exam?.subQuestions[0]
  const verbAnalysis = primarySubQuestion
    ? analyzeCommandVerb({
        commandVerb: primarySubQuestion.commandVerb,
        prompt: primarySubQuestion.prompt,
      })
    : null
  const guidanceSections = item?.exam
    ? buildExamGuidanceSections({
        subQuestions: item.exam.subQuestions,
        methodologySteps: item.methodologySteps,
      })
    : []

  return (
    <div className="mx-auto max-w-[1080px] gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="min-w-0 space-y-4">
        <Link
          className="study-focus-exit"
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'overview' }}
        >
          ← خروج من الامتحان
        </Link>
        <SessionHeader session={session} />
        <SessionAlerts session={session} />
        {finished ? (
          <SessionFinished session={session} unitId={unitId} />
        ) : item?.exam ? (
          <section className="space-y-5 border-t-2 border-border pt-5">
            <h3 className="text-xl text-secondary" tabIndex={-1} ref={heading}>
              السؤال {item.ordinal + 1}
              {item.exam.subQuestions.length > 1 ? ` (${item.exam.subQuestions.length} أجزاء)` : ''}
            </h3>
            <Attribution
              format={
                item.exam.kind === 'bac'
                  ? 'bac'
                  : item.exam.kind === 'extraction'
                    ? 'extraction'
                    : 'suggested'
              }
              year={item.exam.year}
            />
            <div className="flex flex-wrap items-center gap-2">
              {item.exam.topic ? <Badge>{item.exam.topic}</Badge> : null}
              {item.exam.subQuestions.length <= 1 && item.exam.label ? (
                <Badge tone="info">{item.exam.label}</Badge>
              ) : null}
            </div>
            {item.exam.passage ? (
              <figure className="rounded-control border-2 border-border bg-surface-soft p-4">
                <figcaption className="mb-2 text-base font-semibold text-muted">السند</figcaption>
                <p className="lesson-prose whitespace-pre-line">
                  <InlineFormattedText text={item.exam.passage} />
                </p>
              </figure>
            ) : null}

            {item.exam.subQuestions.length > 1 ? (
              <ol className="space-y-3 rounded-control border-2 border-border bg-surface p-4">
                {item.exam.subQuestions.map((sub, subIdx) => (
                  <li
                    key={sub.id}
                    className="space-y-1 border-b border-border-soft pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="info">{sub.label || `الجزء ${subIdx + 1}`}</Badge>
                      {sub.commandVerb ? (
                        <span className="text-[14px] font-bold text-secondary">
                          فعل الأمر: {sub.commandVerb}
                        </span>
                      ) : null}
                    </div>
                    <p className="lesson-prose">
                      <InlineFormattedText text={sub.prompt} />
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="lesson-prose">
                <InlineFormattedText text={item.exam.prompt} />
              </p>
            )}

            {step === 'answer' && item.guidance === 'guided' && guidanceSections.length > 0 ? (
              <div className="space-y-3 rounded-control border-2 border-border bg-surface-soft p-4">
                <p className="text-base font-bold text-primary">منهجية البناء الموجّه</p>
                {guidanceSections.map((section) => (
                  <section
                    key={`${section.subQuestionIndex}-${section.commandIndex}-${section.verb}`}
                  >
                    <h4 className="font-semibold text-text">
                      {section.label ? `${section.label} — ` : ''}
                      {section.verb}
                    </h4>
                    <ol className="list-decimal space-y-1 ps-6 text-[16px] leading-8">
                      {section.steps.map((guidanceStep) => (
                        <li key={guidanceStep}>{guidanceStep}</li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            ) : step === 'answer' && item.guidance === 'semi_guided' ? (
              <Alert tone="info" title="إرشاد شبه موجّه">
                {verbAnalysis && verbAnalysis.status !== 'none'
                  ? `فعل الأمر: ${verbAnalysis.verb}. ركّز على العناصر الأساسية دون سرد خارج المطلوب.`
                  : 'نظّم إجابتك في نقاط واضحة وفق المطلوب في السؤال ثم اكتب خلاصتك.'}
              </Alert>
            ) : item.exam.commandVerb ? (
              <Alert tone="info" title="المستوى المستقل">
                فعل الأمر: {item.exam.commandVerb}. أنشئ إجابتك الكاملة وحدك على الورقة قبل كشف
                النموذج.
              </Alert>
            ) : null}

            <label className="block">
              {item.exam.subQuestions.length > 1
                ? 'مساحة إجابة واحدة لجميع أجزاء السؤال (أو خلاصة ما كتبته على الورقة)'
                : 'خلاصة ما كتبته على الورقة (للتشخيص والمراجعة، اختياري)'}
              <textarea
                value={session.input.answer}
                onChange={(event) => session.remember({ answer: event.target.value, selected: [] })}
                rows={4}
                maxLength={8000}
                disabled={session.busy || step !== 'answer'}
                placeholder="نظّم إجابتك في نقاط واضحة حسب الأجزاء المطلوبة..."
                className={`${inputClass} leading-8 disabled:bg-surface-soft`}
              />
            </label>

            {step === 'answer' ? (
              <div className="space-y-3">
                <label className="flex min-h-14 items-start gap-3 rounded-control border-2 border-control-border p-3">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    className="mt-1 size-5"
                  />
                  <span className="text-[16px] leading-7">
                    كتبت إجابتي كاملة على ورقة الإجابة (أو في المساحة أعلاه)، وأريد مقارنتها
                    بالنموذج.
                  </span>
                </label>
                <ThumbZoneBar>
                  <Button
                    className="w-full"
                    disabled={!confirmed || session.busy}
                    onClick={() => void session.submit()}
                  >
                    {session.busy ? 'جارٍ التسجيل…' : 'أتممت المحاولة ← جاهز لكشف النموذج'}
                  </Button>
                </ThumbZoneBar>
              </div>
            ) : step === 'reveal' ? (
              <ThumbZoneBar className="space-y-2">
                <Button
                  className="w-full"
                  disabled={session.busy}
                  onClick={() => void session.reveal()}
                >
                  أظهر الإجابة النموذجية
                </Button>
              </ThumbZoneBar>
            ) : (
              <div className="space-y-4 rounded-control border-2 border-border bg-surface-tint/40 p-4">
                {session.revealed?.subAnswers && session.revealed.subAnswers.length > 1 ? (
                  <div className="space-y-3">
                    <p className="text-base font-semibold text-muted">
                      الإجابة النموذجية لجميع الأجزاء
                    </p>
                    {session.revealed.subAnswers.map((subAns, idx) => (
                      <div
                        key={subAns.subQuestionId}
                        className="space-y-1 rounded-control border-2 border-border bg-surface p-3.5"
                      >
                        <p className="font-heading text-[15px] font-extrabold text-primary">
                          {subAns.label || `الجزء ${idx + 1}`}: {subAns.prompt}
                        </p>
                        <p className="lesson-prose whitespace-pre-line">
                          <InlineFormattedText text={subAns.modelAnswer} />
                        </p>
                      </div>
                    ))}
                  </div>
                ) : session.revealed?.modelAnswer ? (
                  <div>
                    <p className="mb-1 text-base font-semibold text-muted">الإجابة النموذجية</p>
                    <p className="lesson-prose whitespace-pre-line">
                      <InlineFormattedText text={session.revealed.modelAnswer} />
                    </p>
                  </div>
                ) : (
                  <p className="text-[15px] text-muted">لا تتوفر إجابة نموذجية لهذا السؤال الآن.</p>
                )}

                {session.revealed?.methodologyTip ? (
                  <div className="rounded-control border-2 border-text bg-accent-yellow/35 p-3.5 text-[16px] leading-8 text-text">
                    <p className="mb-1 font-heading text-[15px] font-extrabold text-text">
                      تنبيه منهجي
                    </p>
                    <InlineFormattedText text={session.revealed.methodologyTip} />
                  </div>
                ) : null}

                {session.revealed?.explanation ? (
                  <p className="text-[16px] leading-8">{session.revealed.explanation}</p>
                ) : null}

                <OpenAnswerFeedback
                  studentAnswer={session.input.answer || item.feedback?.studentAnswer || ''}
                  modelAnswer={session.revealed?.modelAnswer ?? null}
                  selfCheckCriteria={session.revealed?.selfCheckCriteria ?? []}
                  commandVerb={item.exam.commandVerb}
                  prompt={item.exam.prompt}
                  selfAssessment={session.revealed?.selfAssessment ?? null}
                />

                <div className="space-y-2">
                  <p className="text-base font-semibold text-muted">قيّم إجابتك مقابل النموذج</p>
                  <div className="flex flex-wrap gap-2">
                    {SELF_ASSESSMENT_OPTIONS.map(([value, label]) => (
                      <Button
                        key={value}
                        tone={session.revealed?.selfAssessment === value ? 'primary' : 'secondary'}
                        disabled={session.busy}
                        onClick={() => void session.assess(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  {session.revealed?.selfAssessment ? (
                    <Badge tone="success">سجّلنا تقييمك</Badge>
                  ) : null}
                </div>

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
            )}

            {session.errorText ? <Alert tone="danger">{session.errorText}</Alert> : null}
          </section>
        ) : null}
      </div>
      <aside className="mt-4 space-y-4 lg:mt-0">
        {item ? (
          <QuestionAnalysisCard
            item={item}
            revealed={session.revealed}
            includeMethodology={false}
          />
        ) : null}
        <Card className="space-y-2">
          <details>
            <summary className="min-h-12 cursor-pointer py-2 font-heading text-lg font-extrabold text-primary">
              لماذا نكتب على الورقة أولاً؟
            </summary>
            <p className="text-[15px] leading-7 text-muted">
              في البكالوريا تكتب على الورقة لا في التطبيق. نعيد نفس الشروط: اكتب، أكّد، ثم قارن
              بالنموذج وقيّم نفسك بمعايير التصحيح.
            </p>
          </details>
        </Card>
      </aside>
    </div>
  )
}
