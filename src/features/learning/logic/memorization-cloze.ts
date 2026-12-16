export type ClozeSegment = {
  text: string
  phraseIndex: number | null
  phrase: string | null
}

const ARABIC_DIACRITICS_OR_TATWEEL = /[\u064B-\u065F\u0670\u0640]/

function buildIndexMap(source: string): { normalized: string; starts: number[]; ends: number[] } {
  let normalized = ''
  const starts: number[] = []
  const ends: number[] = []

  for (let i = 0; i < source.length; ) {
    const ch = source[i]
    if (!ch || ARABIC_DIACRITICS_OR_TATWEEL.test(ch)) {
      if (ends.length > 0) ends[ends.length - 1] = i + 1
      i++
      continue
    }
    normalized += ch
    starts.push(i)
    let end = i + 1
    while (end < source.length && ARABIC_DIACRITICS_OR_TATWEEL.test(source[end] ?? '')) {
      end++
    }
    ends.push(end)
    i = end
  }

  return { normalized, starts, ends }
}

function stripMarks(value: string): string {
  return value.replace(/[\u064B-\u065F\u0670\u0640]/g, '').trim()
}

/**
 * Splits `text` into plain and recall-masked segments for `hiddenPhrases` while
 * preserving exact original diacritics and religious script characters intact.
 */
export function splitParagraphWithCloze(
  text: string,
  hiddenPhrases: readonly string[],
): ClozeSegment[] {
  const candidates = Array.from(
    new Map(
      hiddenPhrases
        .map((phrase, index) => ({
          raw: phrase.trim(),
          norm: stripMarks(phrase),
          index,
        }))
        .filter((entry) => entry.norm.length >= 2)
        .map((entry) => [entry.norm, entry]),
    ).values(),
  ).sort((a, b) => b.norm.length - a.norm.length)

  if (candidates.length === 0 || !text) {
    return text ? [{ text, phraseIndex: null, phrase: null }] : []
  }

  const { normalized, starts, ends } = buildIndexMap(text)
  const ranges: Array<{ start: number; end: number; phraseIndex: number; phrase: string }> = []

  const overlaps = (start: number, end: number) =>
    ranges.some((existing) => start < existing.end && end > existing.start)

  for (const candidate of candidates) {
    let from = 0
    while (from < normalized.length) {
      const hit = normalized.indexOf(candidate.norm, from)
      if (hit === -1) break
      const origStart = starts[hit] ?? 0
      const origEnd = ends[hit + candidate.norm.length - 1] ?? text.length
      if (!overlaps(origStart, origEnd)) {
        ranges.push({
          start: origStart,
          end: origEnd,
          phraseIndex: candidate.index,
          phrase: candidate.raw,
        })
      }
      from = hit + candidate.norm.length
    }
  }

  if (ranges.length === 0) {
    return [{ text, phraseIndex: null, phrase: null }]
  }

  ranges.sort((a, b) => a.start - b.start)
  const segments: ClozeSegment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({
        text: text.slice(cursor, range.start),
        phraseIndex: null,
        phrase: null,
      })
    }
    segments.push({
      text: text.slice(range.start, range.end),
      phraseIndex: range.phraseIndex,
      phrase: range.phrase,
    })
    cursor = range.end
  }
  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      phraseIndex: null,
      phrase: null,
    })
  }
  return segments
}
