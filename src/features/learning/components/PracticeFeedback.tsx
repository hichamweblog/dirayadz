import { Alert, Button } from '#/components/ui/primitives'
import type { Round } from '../hooks/use-practice-round'
import { InlineFormattedText } from './lesson/BookSegments'

const ratings = [
  ['precise', 'أجبت بدقة'],
  ['incomplete', 'إجابتي ناقصة'],
  ['needs_review', 'أحتاج إلى مراجعة'],
] as const

export function PracticeFeedback({ round: r }: { round: Round }) {
  const { result, item, busy } = r
  if (!result) return null
  const related = result.relatedPracticeId
  return (
    <div className="space-y-4">
      {item.selectionMode === 'open' ? (
        <>
          <Alert tone="info" title="حُفظت إجابتك">
            قارن محاولتك بالنموذج، ثم قيّم إجابتك.
          </Alert>
          {result.modelAnswer ? (
            <div className="rounded-card border-2 border-text bg-surface-soft p-4 shadow-hard-sm">
              <h3 className="text-xl text-secondary">الإجابة النموذجية</h3>
              <p className="lesson-prose whitespace-pre-line">
                <InlineFormattedText text={result.modelAnswer} />
              </p>
            </div>
          ) : null}
          {result.selfCheckCriteria.length ? (
            <section>
              <h3>عناصر التحقق</h3>
              <ul className="list-inside list-disc">
                {result.selfCheckCriteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {result.explanation ? (
            <p>
              <InlineFormattedText text={result.explanation} />
            </p>
          ) : null}
          <fieldset className="grid min-w-0 gap-2 sm:grid-cols-3" disabled={busy}>
            <legend className="mb-2">قيّم إجابتك</legend>
            {ratings.map(([rating, label]) => (
              <Button
                key={rating}
                aria-pressed={result.selfAssessment === rating}
                tone={result.selfAssessment === rating ? 'primary' : 'secondary'}
                onClick={() => void r.assess(rating)}
              >
                {label}
              </Button>
            ))}
          </fieldset>
          {result.selfAssessment ? (
            <p role="status" className="text-success">
              ✓ حُفظ تقييمك الذاتي.
            </p>
          ) : null}
        </>
      ) : (
        <Alert
          tone={result.isCorrect ? 'success' : 'danger'}
          title={result.isCorrect ? 'إجابة صحيحة' : 'إجابة غير صحيحة'}
        >
          <InlineFormattedText
            text={
              result.explanation ||
              result.modelAnswer ||
              'راجع الاختيارات الصحيحة المعلّمة أعلاه. لا يوجد تعليل مرفق.'
            }
          />
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="grow" disabled={busy} onClick={() => r.next()}>
          {r.index + 1 >= r.items.length ? 'إنهاء الجولة' : 'السؤال التالي'}
        </Button>
        {related && related !== item.id && r.items.some((i) => i.id === related) ? (
          <Button tone="secondary" disabled={busy} onClick={() => r.next(related)}>
            تدريب آخر على المفهوم نفسه
          </Button>
        ) : null}
        {r.index + 1 < r.items.length ? (
          <Button tone="ghost" disabled={busy} onClick={r.finish}>
            إنهاء الجولة وعرض ملخّصي
          </Button>
        ) : null}
      </div>
    </div>
  )
}
