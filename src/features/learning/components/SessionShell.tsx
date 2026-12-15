import { Link } from '@tanstack/react-router'
import { Alert, Button, Card, ProgressBar, Skeleton } from '#/components/ui/primitives'
import type { LearningSession } from '../hooks/use-learning-session'
import { GUIDANCE_LABELS } from '../logic/answering'
import { STAGE_LABELS } from '../logic/coverage'

/** رأس الجلسة: تقدّم حقيقي (سؤال من عدد أسئلة) لا نسبة إتقان. */
export function SessionHeader({ session }: { session: LearningSession }) {
  const view = session.payload?.session
  if (!view) return null
  const answered = session.payload?.stats.answered ?? 0
  const total = Math.max(view.total, 1)

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[17px] font-semibold">
          {view.mode === 'exam'
            ? 'جلسة امتحان'
            : view.mode === 'understanding'
              ? 'جلسة فهم'
              : 'جلسة تدريب'}
          {view.stage ? ` · ${STAGE_LABELS[view.stage]}` : ''}
        </p>
        <p className="text-[15px] text-muted">
          السؤال {Math.min(view.cursor + 1, total)} من {total} · أُجيب عن {answered}
        </p>
      </div>
      <ProgressBar
        value={Math.round((answered / total) * 100)}
        label={`تقدّم الجلسة: ${answered} من ${total}`}
      />
    </Card>
  )
}

export function SessionGuidanceBadge({ session }: { session: LearningSession }) {
  const guidance = session.item?.guidance
  if (!guidance) return null
  return (
    <p className="text-[15px] text-muted">
      طريقة العرض: <b className="text-text">{GUIDANCE_LABELS[guidance]}</b>
    </p>
  )
}

/** رسائل الفشل بلغة المستخدم، مع إجراء واحد لكل حالة. */
export function SessionAlerts({ session }: { session: LearningSession }) {
  if (session.loading || !session.errorText) return null

  return (
    <div className="space-y-3">
      <Alert tone={session.isContentGap ? 'info' : 'warning'} title="تعذّر متابعة الجلسة">
        {session.errorText}
      </Alert>
      <div className="flex flex-wrap gap-3">
        {session.isExpired || session.errorCode === 'SESSION_NOT_FOUND' ? (
          <Button onClick={() => void session.restart()}>ابدأ جلسة جديدة</Button>
        ) : session.isContentGap ? null : (
          <Button tone="ghost" onClick={() => void session.restart()}>
            أعد المحاولة
          </Button>
        )}
        {session.errorCode === 'RATE_LIMITED' ? (
          <p className="text-[15px] text-muted">إجاباتك محفوظة؛ عُد بعد دقائق قليلة.</p>
        ) : null}
      </div>
    </div>
  )
}

export function SessionLoading() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}

export function SessionFinished({ session, unitId }: { session: LearningSession; unitId: string }) {
  const stats = session.payload?.stats
  if (!stats) return null
  return (
    <Card className="mx-auto max-w-[720px] space-y-4 text-center">
      <h2 className="text-2xl">أنهيت هذه الجلسة</h2>
      <p className="text-[16px] leading-8">
        {stats.answered} سؤالاً في هذه الجلسة: {stats.correct} دقيقة، {stats.incorrect} تحتاج مراجعة.
        الأرقام هنا ما سجّلناه فعلاً — لا نسبة إتقان محسوبة من غيرها.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => void session.restart()}>جلسة أخرى</Button>
        <Link
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'review' }}
          className="inline-flex min-h-12 items-center rounded-control border-2 border-control-border px-5 font-semibold text-link"
        >
          راجع البطاقات المستحقة
        </Link>
        <Link
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'exam' }}
          className="inline-flex min-h-12 items-center text-link underline"
        >
          أسئلة التحضير للبكالوريا
        </Link>
      </div>
      {stats.remaining > 0 ? (
        <p className="text-[15px] text-muted">
          بقي {stats.remaining} عنصرًا في قائمة هذه الوحدة؛ يظهر في الجلسة التالية.
        </p>
      ) : null}
    </Card>
  )
}

export function GapNotice({ session, unitId }: { session: LearningSession; unitId: string }) {
  if (!session.isContentGap || session.payload) return null
  return (
    <Card className="mx-auto max-w-[720px] space-y-3">
      <h2 className="text-xl">هذه المرحلة غير متاحة بعد في هذه الوحدة</h2>
      <p className="text-[16px] leading-8 text-muted">
        لا نفتح مرحلة إلا إذا كان لها محتوى قابل للتصحيح: أسئلة بمفاتيح أو إجابات نموذجية، وبطاقات
        بمحدّدات مراجعة. عند عدم اكتمال المحتوى تظهر المرحلة في لوحة الإدارة بدل أن تُفتح لك بنسخة
        ناقصة.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/units/$unitId"
          params={{ unitId }}
          search={{ tab: 'lesson' }}
          className="inline-flex min-h-12 items-center rounded-control border-2 border-control-border px-5 font-semibold text-link"
        >
          أكمل القراءة أولاً
        </Link>
      </div>
    </Card>
  )
}
