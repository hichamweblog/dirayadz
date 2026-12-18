import { useState } from 'react'
import { Button, Card, EmptyState } from '#/components/ui/primitives'
import { splitParagraphWithCloze } from '../logic/memorization-cloze'
import { BookSegments } from './lesson/BookSegments'

export type MemorizationCardItem = {
  id: string
  title?: string | null
  body: string
  isOfficialConceptual?: boolean
  hiddenPhrases?: string[]
}

function ClozeBody({
  body,
  hiddenPhrases,
  maskPhrases,
  revealedMap,
  onTogglePhrase,
}: {
  body: string
  hiddenPhrases: string[]
  maskPhrases: boolean
  revealedMap: Record<string, boolean>
  onTogglePhrase: (key: string) => void
}) {
  if (!maskPhrases || hiddenPhrases.length === 0) {
    return <BookSegments body={body} />
  }

  const lines = body.split('\n')
  return (
    <div className="space-y-3">
      {lines.map((line, lineIdx) => {
        const lineKey = `l-${lineIdx}-${line.slice(0, 16)}`
        if (!line.trim()) return null
        const segments = splitParagraphWithCloze(line, hiddenPhrases)
        return (
          <p key={lineKey} className="lesson-prose leading-9 text-text">
            {segments.map((segment, segIdx) => {
              const segKey = `${lineKey}-s-${segIdx}`
              if (segment.phraseIndex === null) {
                return <span key={segKey}>{segment.text}</span>
              }
              const toggleKey = `${lineIdx}:${segIdx}`
              const shown = Boolean(revealedMap[toggleKey])
              return (
                <button
                  key={segKey}
                  type="button"
                  onClick={() => onTogglePhrase(toggleKey)}
                  aria-pressed={shown}
                  className={`mx-1 inline-flex min-h-10 items-center rounded-control border-2 px-2.5 py-0.5 font-bold transition ${
                    shown
                      ? 'border-success bg-success-soft text-success'
                      : 'border-text bg-accent-yellow text-text shadow-hard-sm hover:bg-warning-soft'
                  }`}
                >
                  {shown ? segment.text : '[ ...... اضغط لاسترجاع العبارة ]'}
                </button>
              )
            })}
          </p>
        )
      })}
    </div>
  )
}

export function MemorizationDeck({ items }: { items: MemorizationCardItem[] }) {
  const officialItems = items.filter((item) => item.isOfficialConceptual !== false)
  const [coveredIds, setCoveredIds] = useState<string[]>([])
  const [maskedCardIds, setMaskedCardIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const item of officialItems) {
      if ((item.hiddenPhrases?.length ?? 0) > 0) {
        initial[item.id] = true
      }
    }
    return initial
  })
  const [revealedPhrasesByCard, setRevealedPhrasesByCard] = useState<
    Record<string, Record<string, boolean>>
  >({})

  if (officialItems.length === 0) {
    return (
      <EmptyState
        title="لا يوجد ملخص حفظ مفاهيمي منشور لهذه الوحدة بعد"
        description="تُدرج هنا العناصر المفاهيمية الرسمية المقررة للحفظ بعد اعتمادها ونشرها."
      />
    )
  }

  function toggleItemCover(id: string) {
    setCoveredIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function togglePhraseMasking(id: string) {
    setMaskedCardIds((prev) => ({ ...prev, [id]: !prev[id] }))
    setRevealedPhrasesByCard((prev) => ({ ...prev, [id]: {} }))
  }

  function toggleSinglePhrase(cardId: string, key: string) {
    setRevealedPhrasesByCard((prev) => ({
      ...prev,
      [cardId]: {
        ...(prev[cardId] ?? {}),
        [key]: !prev[cardId]?.[key],
      },
    }))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border-2 border-border bg-surface-soft px-4 py-3">
        <div className="space-y-0.5">
          <p className="font-heading text-base font-extrabold text-text">
            الملخص المفاهيمي المقرر للحفظ ({officialItems.length})
          </p>
          <p className="text-[15px] text-muted">
            {officialItems.some((item) => (item.hiddenPhrases?.length ?? 0) > 0)
              ? 'غطِّ العناصر أو أخفِ العبارات المحددة لتختبر استرجاعك.'
              : 'غطِّ العناصر واحدًا تلو الآخر لتختبر استرجاعك.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            tone="secondary"
            onClick={() => setCoveredIds(officialItems.map((item) => item.id))}
          >
            تغطية الكل
          </Button>
          <Button size="sm" tone="ghost" onClick={() => setCoveredIds([])}>
            كشف الكل
          </Button>
        </div>
      </div>

      {officialItems.map((item) => {
        const covered = coveredIds.includes(item.id)
        const phrases = item.hiddenPhrases ?? []
        const hasPhrases = phrases.length > 0
        const maskingActive = hasPhrases && Boolean(maskedCardIds[item.id])

        return (
          <Card key={item.id} className="space-y-3 border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-soft pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {item.title ? (
                  <h3 className="font-heading text-lg font-extrabold text-primary">{item.title}</h3>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasPhrases && !covered ? (
                  <Button
                    size="sm"
                    tone={maskingActive ? 'primary' : 'ghost'}
                    onClick={() => togglePhraseMasking(item.id)}
                  >
                    {maskingActive
                      ? `إظهار العبارات (${phrases.length})`
                      : `إخفاء العبارات (${phrases.length})`}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  tone={covered ? 'secondary' : 'ghost'}
                  aria-pressed={covered}
                  onClick={() => toggleItemCover(item.id)}
                >
                  {covered ? 'اكشف العنصر' : 'تغطية العنصر للتسميع'}
                </Button>
              </div>
            </div>

            {covered ? (
              <button
                type="button"
                onClick={() => toggleItemCover(item.id)}
                className="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed border-text bg-surface-tint p-4 text-center transition hover:bg-surface-soft"
              >
                <span className="font-heading text-lg font-bold text-primary">
                  حاول استذكار {item.title ? `«${item.title}»` : 'هذا العنصر'} غيبًا
                </span>
                <span className="text-[15px] text-muted">اضغط هنا لكشف النص ومقارنة حفظك</span>
              </button>
            ) : (
              <ClozeBody
                body={item.body}
                hiddenPhrases={phrases}
                maskPhrases={maskingActive}
                revealedMap={revealedPhrasesByCard[item.id] ?? {}}
                onTogglePhrase={(key) => toggleSinglePhrase(item.id, key)}
              />
            )}
          </Card>
        )
      })}
    </div>
  )
}
