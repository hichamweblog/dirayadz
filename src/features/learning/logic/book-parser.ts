export type SourceTextView = {
  kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
  body: string
  reference: string | null
  surah: string | null
  ayah?: string | null
}

export type InlineRun =
  | { type: 'plain'; text: string }
  | { type: 'quran'; text: string; reference?: string }
  | { type: 'hadith'; text: string; reference?: string }

export type CalloutTone = 'understand' | 'keywords' | 'benefit' | 'warning'

export type ListEntry = {
  marker?: string
  label?: string
  body: string
}

export type BookSegment =
  | { type: 'heading'; level: 3 | 4; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'callout'; tone: CalloutTone; title: string; body: string }
  | { type: 'list'; bulletStyle: 'primary' | 'sub' | 'numbered'; items: ListEntry[] }
  | { type: 'table'; headers: string[]; rows: string[][] }

export function withUniqueKeys<T>(
  items: T[],
  makeKey: (item: T) => string,
): { key: string; value: T }[] {
  const counts = new Map<string, number>()
  return items.map((item) => {
    const base = makeKey(item)
    const n = (counts.get(base) ?? 0) + 1
    counts.set(base, n)
    return { key: n === 1 ? base : `${base}#${n}`, value: item }
  })
}

const QURAN_OR_HADITH_RE = /(﴿[^﴾]+﴾(?:\s*\[[^\]]+\])?|«[^»]{14,}»(?:\s*\[[^\]]+\])?)/g

export function splitInlineRuns(text: string): InlineRun[] {
  const runs: InlineRun[] = []
  let lastIndex = 0

  for (const match of text.matchAll(QURAN_OR_HADITH_RE)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      runs.push({ type: 'plain', text: text.slice(lastIndex, start) })
    }
    const token = match[0]
    const refMatch = token.match(/([﴾»])\s*(\[[^\]]+\])$/)
    const reference = refMatch?.[2]
    const core = reference ? token.slice(0, token.length - reference.length).trimEnd() : token
    if (token.startsWith('﴿')) {
      runs.push({ type: 'quran', text: core, ...(reference ? { reference } : {}) })
    } else {
      runs.push({ type: 'hadith', text: core, ...(reference ? { reference } : {}) })
    }
    lastIndex = start + token.length
  }

  if (lastIndex < text.length) {
    runs.push({ type: 'plain', text: text.slice(lastIndex) })
  }

  return runs.length > 0 ? runs : [{ type: 'plain', text }]
}

export function splitLabelAndBody(text: string): { label?: string; body: string } {
  const colonIdx = text.indexOf(':')
  if (colonIdx > 0 && colonIdx <= 65) {
    const before = text.slice(0, colonIdx).trim()
    const after = text.slice(colonIdx + 1).trim()
    // Avoid splitting inside Qur'an/Hadith citation brackets like [البقرة: 285]
    if (
      before.length >= 2 &&
      !before.includes('[') &&
      !before.includes('﴿') &&
      !before.includes('«') &&
      after.length > 0
    ) {
      return { label: `${before}:`, body: after }
    }
  }
  return { body: text }
}

function classifyCallout(line: string): { tone: CalloutTone; title: string; body: string } | null {
  const cleaned = line.replace(/^[●▪\-–—\s]+/, '').trim()
  const rules: { pattern: RegExp; tone: CalloutTone }[] = [
    { pattern: /^(كيف يفهمها الطالب؟|توضيح للطالب)/, tone: 'understand' },
    {
      pattern: /^(كيف يكتشفها الطالب في السندات؟|الكلمات المفتاحية|شفرة الكلمات|مؤشرات)/,
      tone: 'keywords',
    },
    { pattern: /^(فائدة|مثال تطبيقي|أمثلة التطبيق|كبسولة)/, tone: 'benefit' },
    {
      pattern: /^(تنبيه|تحذير|خطأ قاتل|قاعدة ذهبية|قاعدة البكالوريا|ملاحظة منهجية)/,
      tone: 'warning',
    },
  ]

  for (const rule of rules) {
    if (!rule.pattern.test(cleaned)) continue
    const sepMatch = cleaned.match(/^([^:؟]+[:؟])\s*(.*)$/)
    if (sepMatch) {
      const title = (sepMatch[1] ?? '').trim()
      const rest = (sepMatch[2] ?? '').trim()
      if (title) return { tone: rule.tone, title, body: rest }
    }
    return { tone: rule.tone, title: cleaned, body: '' }
  }
  return null
}

function isMajorHeading(line: string): 3 | 4 | null {
  if (/^(?:أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً|ثامناً|مدخل\s)/.test(line)) {
    return 3
  }
  if (/^(?:القسم\s+(?:الأول|الثاني|الثالث|الرابع|الخامس)|قواعد منهجية)/.test(line)) {
    return 3
  }
  if (/^(?:[أبجدهـ]\.|[1-9]\.)\s+[^\n:]{2,70}$/.test(line) && !line.includes('﴿')) {
    return 4
  }
  if (
    /^-?\s*(?:تفكيك|أقسام\s|ضوابط\s|طرق\s|أهمية\s|آثار\s|مفهوم\s)/.test(line) &&
    !line.includes('﴿') &&
    line.length <= 75
  ) {
    return 4
  }
  return null
}

function parsePipeTable(lines: string[]): BookSegment | null {
  const cleanedRows = lines
    .map((line) =>
      line
        .trim()
        .replace(/^\d+\.\s*/, '')
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim()),
    )
    .filter((cells) => cells.length >= 2 && !cells.every((cell) => /^[-:]+$/.test(cell)))

  if (cleanedRows.length === 0) return null
  const [headers, ...rows] = cleanedRows
  if (!headers) return null
  return { type: 'table', headers, rows }
}

export function parseBookBlocks(raw: string): BookSegment[] {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  const segments: BookSegment[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index] ?? ''

    if (line.includes('|') && line.split('|').length >= 2) {
      const tableLines: string[] = []
      while (index < lines.length && (lines[index] ?? '').includes('|')) {
        tableLines.push(lines[index] ?? '')
        index += 1
      }
      const parsedTable = parsePipeTable(tableLines)
      if (parsedTable) segments.push(parsedTable)
      continue
    }

    const headingLevel = isMajorHeading(line)
    if (headingLevel) {
      segments.push({ type: 'heading', level: headingLevel, text: line.replace(/^-+/, '').trim() })
      index += 1
      continue
    }

    const callout = classifyCallout(line)
    if (callout) {
      segments.push({
        type: 'callout',
        tone: callout.tone,
        title: callout.title,
        body: callout.body,
      })
      index += 1
      continue
    }

    if (line.startsWith('●')) {
      const items: ListEntry[] = []
      while (index < lines.length && (lines[index] ?? '').startsWith('●')) {
        const entry = (lines[index] ?? '').slice(1).trim()
        const calloutEntry = classifyCallout(entry)
        if (calloutEntry) break
        items.push(splitLabelAndBody(entry))
        index += 1
      }
      if (items.length > 0) {
        segments.push({ type: 'list', bulletStyle: 'primary', items })
        continue
      }
    }

    if (line.startsWith('▪')) {
      const items: ListEntry[] = []
      while (index < lines.length && (lines[index] ?? '').startsWith('▪')) {
        const entry = (lines[index] ?? '').slice(1).trim()
        items.push(splitLabelAndBody(entry))
        index += 1
      }
      if (items.length > 0) {
        segments.push({ type: 'list', bulletStyle: 'sub', items })
        continue
      }
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: ListEntry[] = []
      while (index < lines.length && /^\d+\.\s+/.test(lines[index] ?? '')) {
        const current = lines[index] ?? ''
        if (isMajorHeading(current)) break
        const match = current.match(/^(\d+)\.\s+(.+)$/)
        if (!match) break
        const parsed = splitLabelAndBody(match[2] ?? '')
        items.push({ marker: match[1], ...parsed })
        index += 1
      }
      if (items.length > 0) {
        segments.push({ type: 'list', bulletStyle: 'numbered', items })
        continue
      }
    }

    segments.push({ type: 'paragraph', text: line.replace(/^-/, '').trim() })
    index += 1
  }

  return segments
}

function normalizeHeadingForMatch(text: string): string {
  return text.replace(/[:.\-–—،()[\]{}«»﴿﴾\s]+/g, ' ').trim()
}

export function stripDuplicateLeadingHeading(
  segments: BookSegment[],
  containerTitle: string | null | undefined,
): BookSegment[] {
  if (!containerTitle || segments.length === 0) return segments
  const first = segments[0]
  if (first?.type !== 'heading' || first.level !== 3) return segments

  const normHeader = normalizeHeadingForMatch(containerTitle)
  const normHeading = normalizeHeadingForMatch(first.text)
  if (normHeading.length < 8) return segments

  if (
    normHeader === normHeading ||
    normHeader.startsWith(normHeading) ||
    normHeading.startsWith(normHeader)
  ) {
    return segments.slice(1)
  }
  return segments
}
