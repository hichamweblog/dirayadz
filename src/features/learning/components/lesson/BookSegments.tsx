import type {
  BookSegment,
  CalloutTone,
  ListEntry,
  SourceTextView,
} from '#/features/learning/logic/book-parser'
import {
  parseBookBlocks,
  splitInlineRuns,
  stripDuplicateLeadingHeading,
  withUniqueKeys,
} from '#/features/learning/logic/book-parser'

const CALLOUT_STYLES: Record<CalloutTone, { wrap: string; title: string }> = {
  understand: {
    wrap: 'bg-surface-soft text-text',
    title: 'text-primary',
  },
  keywords: {
    wrap: 'bg-secondary-soft text-text',
    title: 'text-secondary',
  },
  benefit: {
    wrap: 'bg-success-soft text-text',
    title: 'text-success',
  },
  warning: {
    wrap: 'bg-warning-soft text-text',
    title: 'text-warning',
  },
}

export function InlineFormattedText({ text }: { text: string }) {
  const runs = splitInlineRuns(text)
  return (
    <>
      {runs.map((run, index) => {
        const key = `${run.type}-${index}`
        if (run.type === 'quran') {
          return (
            <span key={key} className="inline">
              <ScriptFont />
              <span className="quran-inline">{run.text}</span>
              {run.reference ? (
                <span className="ms-1 text-[16px] font-semibold text-muted">{run.reference}</span>
              ) : null}
            </span>
          )
        }
        if (run.type === 'hadith') {
          return (
            <span key={key} className="inline">
              <ScriptFont />
              <span className="hadith-inline">{run.text}</span>
              {run.reference ? (
                <span className="ms-1 text-[16px] font-semibold text-muted">{run.reference}</span>
              ) : null}
            </span>
          )
        }
        return <span key={key}>{run.text}</span>
      })}
    </>
  )
}

function ScriptFont() {
  return (
    <link
      rel="stylesheet"
      precedence="scripture"
      href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Amiri+Quran&display=swap"
    />
  )
}

export function ScripturalSourceCard({ source }: { source: SourceTextView }) {
  const isQuran = source.kind === 'quran'
  const isHadith = source.kind === 'hadith'
  return (
    <figure className="rounded-card border-2 border-border bg-surface-tint px-4 py-5 text-center shadow-hard-sm sm:px-6">
      {isQuran || isHadith ? <ScriptFont /> : null}
      <blockquote className={isQuran ? 'quran-text' : isHadith ? 'hadith-text' : 'lesson-prose'}>
        {source.body}
      </blockquote>
      {source.surah || source.ayah || source.reference ? (
        <figcaption className="mt-2 text-center text-[15px] font-semibold text-muted">
          {[
            source.surah && !source.reference?.includes(source.surah) ? source.surah : null,
            source.reference,
            source.ayah && !source.reference?.includes(source.ayah) ? `الآية ${source.ayah}` : null,
          ]
            .filter(Boolean)
            .join(' — ')}
        </figcaption>
      ) : null}
    </figure>
  )
}

function BookList({
  bulletStyle,
  items,
}: {
  bulletStyle: 'primary' | 'sub' | 'numbered'
  items: ListEntry[]
}) {
  const keyedItems = withUniqueKeys(
    items,
    (item) => `${item.marker ?? ''}:${item.body.slice(0, 32)}`,
  )
  return (
    <ul
      className={bulletStyle === 'sub' ? 'space-y-2 border-s-4 border-border ps-4' : 'space-y-2.5'}
    >
      {keyedItems.map(({ key, value: item }) => (
        <li key={key} className="lesson-prose flex items-start gap-3">
          {bulletStyle === 'numbered' && item.marker ? (
            <span className="mt-1.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border-2 border-border bg-surface-soft px-1.5 text-[14px] font-bold text-primary tabular">
              {item.marker}
            </span>
          ) : bulletStyle === 'primary' ? (
            <span
              aria-hidden="true"
              className="mt-3.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary"
            />
          ) : (
            <span aria-hidden="true" className="mt-3.5 h-2 w-2 shrink-0 rotate-45 bg-secondary" />
          )}
          <div className="min-w-0 flex-1">
            {item.label ? <strong className="font-bold text-text">{item.label} </strong> : null}
            <InlineFormattedText text={item.body} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function SegmentBlock({ segment }: { segment: BookSegment }) {
  if (segment.type === 'heading') {
    if (segment.level === 3) {
      return <h3 className="mt-8 text-2xl font-extrabold text-secondary">{segment.text}</h3>
    }
    return (
      <h4 className="mt-1 border-b-2 border-border pb-1.5 text-[19px] font-bold text-secondary">
        {segment.text}
      </h4>
    )
  }

  if (segment.type === 'callout') {
    const style = CALLOUT_STYLES[segment.tone]
    return (
      <div
        className={`rounded-control border-2 border-text p-3.5 text-[18px] leading-[1.9] ${style.wrap}`}
      >
        <p className={`text-[17px] font-extrabold ${style.title}`}>{segment.title}</p>
        {segment.body ? (
          <p className="mt-1">
            <InlineFormattedText text={segment.body} />
          </p>
        ) : null}
      </div>
    )
  }

  if (segment.type === 'list') {
    return <BookList bulletStyle={segment.bulletStyle} items={segment.items} />
  }

  if (segment.type === 'table') {
    const keyedHeaders = withUniqueKeys(segment.headers, (head) => `th-${head}`)
    const keyedRows = withUniqueKeys(segment.rows, (row) => `tr-${row.join('|')}`)
    return (
      <div className="overflow-x-auto rounded-control border-2 border-border">
        <table className="w-full border-collapse text-start text-[16px]">
          <thead className="bg-primary text-on-primary">
            <tr>
              {keyedHeaders.map((head) => (
                <th key={head.key} className="px-3.5 py-2.5 font-semibold">
                  {head.value}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft bg-surface">
            {keyedRows.map((row, rowIndex) => (
              <tr key={row.key} className={rowIndex % 2 === 1 ? 'bg-surface-soft/45' : ''}>
                {withUniqueKeys(row.value, (cell) => `${row.key}-${cell}`).map((cell) => (
                  <td key={cell.key} className="px-3.5 py-2.5 leading-8">
                    <InlineFormattedText text={cell.value} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <p className="lesson-prose">
      <InlineFormattedText text={segment.text} />
    </p>
  )
}

export function BookSegments({
  body,
  leadingHeadingToSkip,
}: {
  body: string
  emphasis?: { text: string; role?: string }[]
  leadingHeadingToSkip?: string | null
}) {
  const rawSegments = parseBookBlocks(body)
  const segments = stripDuplicateLeadingHeading(rawSegments, leadingHeadingToSkip)
  const keyedSegments = withUniqueKeys(segments, (segment) => {
    if (segment.type === 'heading' || segment.type === 'paragraph') {
      return `${segment.type}:${segment.text.slice(0, 32)}`
    }
    if (segment.type === 'callout') return `callout:${segment.title}:${segment.body.slice(0, 24)}`
    if (segment.type === 'list') return `list:${segment.items[0]?.body.slice(0, 24) ?? ''}`
    return `table:${segment.headers.join('|')}`
  })
  return (
    <div className="space-y-3.5">
      {keyedSegments.map(({ key, value: segment }) => (
        <SegmentBlock key={key} segment={segment} />
      ))}
    </div>
  )
}
