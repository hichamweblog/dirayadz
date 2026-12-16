import { Alert, Badge, Button, Card } from '#/components/ui/primitives'
import { ThumbZoneBar } from './ThumbZoneBar'

export type PracticeSummary = {
  publishedQuestions: number
  wrongCount: number
  lastScore: { correct: number; total: number; pct: number } | null
  activeSession: { sessionId: string; cursor: number; total: number } | null
}

/**
 * بطاقة البداية المختصرة لقسم «3. تدرب» تعرض عدد الأسئلة وآخر نتيجة، مع استئناف تلقائي
 * عند وجود جلسة جارية أو خيار إعادة الأخطاء فقط.
 */
export function PracticeStartCard({
  unitTitle,
  summary,
  busy,
  errorText,
  onStart,
  onRetryWrong,
}: {
  unitTitle?: string
  summary: PracticeSummary | null | undefined
  busy: boolean
  errorText: string | null
  onStart: () => void
  onRetryWrong: () => void
}) {
  const totalQuestions = summary?.publishedQuestions ?? 0
  const active = summary?.activeSession
  const hasResume = Boolean(active && active.cursor > 0 && active.cursor < active.total)
  const lastScore = summary?.lastScore
  const wrongCount = summary?.wrongCount ?? 0

  return (
    <Card className="mx-auto max-w-[680px] space-y-5 border-2 border-text p-5 shadow-hard sm:p-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">3. تدرب — التثبيت السريع</Badge>
          <Badge tone="neutral">{totalQuestions} سؤال تفاعلي</Badge>
        </div>
        <h2 className="font-heading text-2xl font-extrabold text-text">
          {unitTitle ? `تمارين: ${unitTitle}` : 'جلسة تدريب سريعة'}
        </h2>
        <p className="text-[16px] leading-7 text-muted">
          أسئلة تفاعلية سريعة باللمس (اختيار، صواب/خطأ، بنك كلمات، تصنيف، مطابقة) مع تصحيح فوري
          وتعليل مختصر دون الحاجة للوحة المفاتيح.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-control border-2 border-border bg-surface-soft p-3.5">
          <p className="text-[14px] font-bold text-secondary">عدد الأسئلة المتاحة</p>
          <p className="font-heading text-2xl font-extrabold text-text tabular">
            {totalQuestions} سؤال
          </p>
        </div>
        <div className="rounded-control border-2 border-border bg-surface-tint p-3.5">
          <p className="text-[14px] font-bold text-secondary">آخر نتيجة مسجلة</p>
          <p className="font-heading text-2xl font-extrabold text-text tabular">
            {lastScore ? `${lastScore.correct}/${lastScore.total} (${lastScore.pct}%)` : '—'}
          </p>
        </div>
      </div>

      {hasResume && active ? (
        <Alert tone="info" title="استئناف من حيث توقفت">
          توقفت في جلستك الجارية عند السؤال رقم {active.cursor + 1} من {active.total}. اضغط للمتابعة
          فوراً دون فقدان تقدمك.
        </Alert>
      ) : null}

      {errorText ? <Alert tone="warning">{errorText}</Alert> : null}

      <ThumbZoneBar className="space-y-2.5">
        <Button className="w-full" disabled={busy || totalQuestions === 0} onClick={onStart}>
          {busy
            ? 'جارٍ تحضير الجلسة…'
            : hasResume && active
              ? `متابعة التمرين (السؤال ${active.cursor + 1} من ${active.total}) ←`
              : 'ابدأ التمرين ←'}
        </Button>
        {wrongCount > 0 ? (
          <Button tone="secondary" className="w-full" disabled={busy} onClick={onRetryWrong}>
            أعد الأخطاء فقط ({wrongCount})
          </Button>
        ) : null}
      </ThumbZoneBar>
    </Card>
  )
}
