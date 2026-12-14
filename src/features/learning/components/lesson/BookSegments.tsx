import type {
  BookSegment,
  CalloutTone,
  ListEntry,
  SourceTextView,
} from '#/features/learning/logic/book-parser'
import {
  parseBookBlocks,
  splitInlineRuns,
  withUniqueKeys,
} from '#/features/learning/logic/book-parser'

const CALLOUT_STYLES: Record<CalloutTone, { wrap: string; title: string }> = {
  understand: {
    wrap: 'border-s-4 border-primary bg-surface-soft/80 text-text',
    title: 'text-primary',
  },
  keywords: {
    wrap: 'border-s-4 border-secondary bg-[#eef9fa] text-text',
    title: 'text-secondary',
  },
  benefit: {
    wrap: 'border-s-4 border-success bg-success-soft/75 text-text',
    title: 'text-success',
  },
  warning: {
    wrap: 'border-s-4 border-[#c98a00] bg-warning-soft/80 text-text',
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
              <span className="font-quran text-[24px] leading-[2.1] text-link">{run.text}</span>
              {run.reference ? (
                <span className="ms-1 text-[16px] font-semibold text-muted">{run.reference}</span>
              ) : null}
            </span>
          )
        }
        if (run.type === 'hadith') {
          return (
            <span key={key} className="inline">
              <span className="font-hadith text-[22px] leading-[1.9] text-text">{run.text}</span>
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

export function ScripturalSourceCard({ source }: { source: SourceTextView }) {
  const isQuran = source.kind === 'quran'
  const isHadith = source.kind === 'hadith'
  return (
    <figure className="rounded-[12px] border border-border bg-surface-soft p-4">
      <blockquote
        className={
          isQuran
            ? 'quran-text !text-[27px]'
            : isHadith
              ? 'hadith-text !text-[23px]'
              : 'lesson-prose'
        }
      >
        {isQuran && !source.body.includes('﴿') ? `﴿${source.body}﴾` : source.body}
      </blockquote>
      {source.surah || source.reference ? (
        <figcaption className="mt-2 text-center text-[15px] font-semibold text-muted">
          {source.surah ? <span>{source.surah}</span> : null}
          {source.surah && source.reference ? <span> — </span> : null}
          {source.reference ? <span>{source.reference}</span> : null}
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
      className={bulletStyle === 'sub' ? 'space-y-2 border-s-2 border-border ps-4' : 'space-y-2.5'}
    >
      {keyedItems.map(({ key, value: item }) => (
        <li key={key} className="flex items-start gap-2.5 text-[19px] leading-[1.95] text-text">
          {bulletStyle === 'numbered' && item.marker ? (
            <span className="mt-1.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-surface-soft px-1.5 text-[14px] font-bold text-primary tabular">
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
      return (
        <h3 className="mt-2 rounded-e-[8px] border-s-4 border-primary bg-surface-soft/75 px-3.5 py-2 text-[21px] font-extrabold text-primary">
          {segment.text}
        </h3>
      )
    }
    return (
      <h4 className="mt-1 border-b border-border pb-1.5 text-[19px] font-bold text-secondary">
        {segment.text}
      </h4>
    )
  }

  if (segment.type === 'callout') {
    const style = CALLOUT_STYLES[segment.tone]
    return (
      <div className={`rounded-[10px] p-3.5 text-[18px] leading-[1.9] ${style.wrap}`}>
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
      <div className="overflow-x-auto rounded-[10px] border border-border">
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
          <tbody className="divide-y divide-border bg-canvas">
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
  emphasis = [],
}: {
  body: string
  emphasis?: { text: string; role?: string }[]
}) {
  const segments = parseBookBlocks(body)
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
      {emphasis.length > 0 ? (
        <p className="flex flex-wrap gap-1.5 pt-1">
          {withUniqueKeys(emphasis.slice(0, 5), (item) => item.text).map(({ key, value: item }) => (
            <span
              key={key}
              className="rounded-full border border-border bg-surface-soft px-2.5 py-0.5 text-[15px] text-secondary"
            >
              {item.text}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  )
}
