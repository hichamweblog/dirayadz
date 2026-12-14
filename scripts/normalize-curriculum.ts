/**
 * Normalize curriculum content across all 18 units in Supabase without overwriting
 * published unit metadata (`units.status`, `title_ar`, `is_free`), `app_settings`, or `seasons`.
 *
 * Actions performed:
 * 1. Soft-delete leaked Section 3/4/platform blocks from `lesson_blocks`.
 * 2. Assign accurate `section_id` to all genuine Section 1 `lesson_blocks`,
 *    `content_tables`, and `distinction_tables`, and mark Section 2 tables
 *    as `table_type = 'memorization_summary'` (`section_id = null`).
 * 3. Soft-delete the 34 key-less dummy `practice_items` (templates / headers) and
 *    enrich self-contained practice items missing inline Sanad (`U06-PB08`, `U11-CP-D07`, `U18-CP-D02`).
 * 4. Fix `exam_questions`:
 *    - Restore `U09-X-D01P2` verse passage + year (2011) and trim leaked suffix on `U09-X-D01`.
 *    - Insert missing model answer for `U12-QA-S02-S01`.
 *    - Promote Sanad/quote text stored in `qa_bank.topic` into `exam_questions.passage`.
 *    - Split numbered Sanad/Case training pipe-tables into individual interactive `extraction`
 *      questions + `exam_sub_questions` + hidden `exam_model_answers` (inheriting parent status).
 *    - Soft-delete raw Markdown pipe-table parent rows and empty `"الإجابة النموذجية في جدول"` stubs.
 *
 * Usage:
 *   bun scripts/normalize-curriculum.ts            # dry-run (default)
 *   bun scripts/normalize-curriculum.ts --apply    # execute updates against Supabase
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

type Json = Record<string, unknown>

const APPLY = process.argv.includes('--apply')
const UNITS_DIR = join(process.cwd(), 'source_of_truth', 'units')

const SECTION_3_BOUNDARY_RE =
  /^(?:القسم الثالث:\s*(?:الحصر|أسئلة|بنك)|القسم الرابع:|أولاً:\s*أسئلة امتحانات البكالوريا|الحصر الشامل لأسئلة|نصائح تطبيقية لمنصة)/

const ORDINAL_WORDS = ['أولاً', 'ثانياً', 'ثالثاً', 'رابعاً', 'خامساً', 'سادساً', 'سابعاً', 'ثامناً']

const STOP_WORDS = new Set([
  'في',
  'من',
  'على',
  'إلى',
  'عن',
  'أو',
  'و',
  'مع',
  'بين',
  'تحت',
  'حول',
  'لـ',
  'مفهوم',
  'تعريف',
  'حكم',
  'أهمية',
  'الدرس',
  'الوحدة',
  'الإسلام',
  'الإسلامي',
  'الإسلامية',
  'القرآن',
  'الكريم',
])

function stripDiacritics(value: string): string {
  return value.replace(/[\u064B-\u065F\u0670\u0640]/g, '')
}

function normalizeText(value: string): string {
  return stripDiacritics(value)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[«»﴿﴾"'()[\]:؛،؟!.\-–—•●▪/\\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractKeywords(title: string): string[] {
  const cleaned = normalizeText(
    title.replace(/^(أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً)[:\s]*/, ''),
  )
  return cleaned.split(' ').filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
}

function loadEnvLocal(): Record<string, string> {
  const raw = readFileSync(join(process.cwd(), '.env.local'), 'utf8')
  const env: Record<string, string> = {}
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq > 0) env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1)
  }
  return env
}

type SectionMeta = {
  id: string
  title: string
  intro: string | null
  ordinal: string | null
  keywords: string[]
}

function resolveSectionId(sec: Json, unitId: string, idx: number): string {
  return typeof sec.id === 'string' && sec.id.trim()
    ? sec.id.trim()
    : `${unitId}-SEC-${String(idx + 1).padStart(2, '0')}`
}

function resolveBlockId(block: Json, unitId: string, idx: number): string {
  return typeof block.id === 'string' && block.id.trim()
    ? block.id.trim()
    : `${unitId}-BLK-${String(idx + 1).padStart(3, '0')}`
}

function buildSectionMeta(sections: Json[], unitId: string): SectionMeta[] {
  return sections.map((sec, idx) => {
    const id = resolveSectionId(sec, unitId, idx)
    const title = String(sec.title ?? '')
    const intro = typeof sec.intro === 'string' && sec.intro.trim() ? sec.intro.trim() : null
    const ordinal =
      ORDINAL_WORDS.find((word) => title.trim().startsWith(word)) ?? ORDINAL_WORDS[idx] ?? null
    return {
      id,
      title,
      intro,
      ordinal,
      keywords: extractKeywords(title),
    }
  })
}

function blockStartsSection(blockText: string, section: SectionMeta): boolean {
  const firstLine = blockText.trim().split('\n')[0]?.trim() ?? ''
  if (!firstLine) return false
  const normLine = normalizeText(firstLine)
  const normTitle = normalizeText(section.title)
  if (normTitle && (normLine === normTitle || normLine.startsWith(normTitle))) {
    return true
  }
  if (section.intro) {
    const normIntro = normalizeText(section.intro).slice(0, 35)
    if (normIntro.length >= 16 && normalizeText(blockText).startsWith(normIntro)) {
      return true
    }
  }
  if (section.ordinal && firstLine.startsWith(`${section.ordinal}:`)) {
    const overlap = section.keywords.filter((kw) => normLine.includes(kw))
    if (overlap.length >= 1 || section.keywords.length === 0) {
      return true
    }
  }
  return false
}

function assignBlocksToSections(
  blocks: Json[],
  unitId: string,
  sections: SectionMeta[],
  sectionByNode: Map<string, string>,
): { keepIds: Map<string, string | null>; deleteIds: string[] } {
  const s3Idx = blocks.findIndex((b) => SECTION_3_BOUNDARY_RE.test(String(b.text ?? '').trim()))
  const activeCount = s3Idx >= 0 ? s3Idx : blocks.length

  const keepIds = new Map<string, string | null>()
  const deleteIds: string[] = []
  let currentIdx = -1

  blocks.forEach((block, index) => {
    const text = String(block.text ?? '')
    if (!text.trim()) return
    const id = resolveBlockId(block, unitId, index)

    if (index >= activeCount) {
      deleteIds.push(id)
      return
    }

    let matchedIdx = -1
    for (let j = Math.max(0, currentIdx); j < sections.length; j += 1) {
      const candidate = sections[j]
      if (candidate && blockStartsSection(text, candidate)) {
        matchedIdx = j
        break
      }
    }

    if (matchedIdx < 0) {
      const related = Array.isArray(block.related_node_ids)
        ? block.related_node_ids.filter((n): n is string => typeof n === 'string')
        : []
      const mappedIds = new Set(
        related.map((n) => sectionByNode.get(n)).filter((s): s is string => Boolean(s)),
      )
      if (mappedIds.size === 1) {
        const sid = [...mappedIds][0]
        const idx = sections.findIndex((s) => s.id === sid)
        if (idx >= currentIdx && idx >= 0) matchedIdx = idx
      }
    }

    if (matchedIdx >= 0) currentIdx = matchedIdx
    const sectionId = currentIdx >= 0 ? (sections[currentIdx]?.id ?? null) : null
    keepIds.set(id, sectionId)
  })

  return { keepIds, deleteIds }
}

function assignTableSection(
  tableText: string,
  header: string[],
  nodeIds: string[],
  sections: SectionMeta[],
  sectionByNode: Map<string, string>,
  blockTextBySection: Map<string, string>,
): string | null {
  // Overview tables inside المدخل التصوري have multiple ordinals in header (`أولاً | ثانياً | ...`).
  const normHeader = normalizeText(header.join(' '))
  const ordinalHits = ORDINAL_WORDS.filter((ord) => normHeader.includes(normalizeText(ord)))
  if (ordinalHits.length >= 2) return null

  const nodeSections = new Set(
    nodeIds.map((id) => sectionByNode.get(id)).filter((s): s is string => Boolean(s)),
  )
  if (nodeSections.size === 1) return [...nodeSections][0] ?? null

  const normTable = normalizeText(`${header.join(' ')} ${tableText}`)
  let bestId: string | null = null
  let bestScore = 0

  for (const sec of sections) {
    let score = 0
    for (const kw of sec.keywords) {
      if (normHeader.includes(kw)) score += 3
      else if (normTable.includes(kw)) score += 1
    }
    const secBody = normalizeText(blockTextBySection.get(sec.id) ?? '')
    for (const cell of header) {
      const cleanCell = normalizeText(cell)
      if (cleanCell.length >= 5 && secBody.includes(cleanCell)) score += 2
    }
    if (score > bestScore) {
      bestScore = score
      bestId = sec.id
    }
  }

  return bestScore > 0 ? bestId : (sections[sections.length - 1]?.id ?? null)
}

function parsePipeTable(markdown: string): { headers: string[]; rows: string[][] } | null {
  const lines = markdown
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') || l.includes('|'))
  if (lines.length < 2) return null

  const splitRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())

  const headers = splitRow(lines[0] ?? '')
  if (headers.length < 2) return null

  const rows: string[][] = []
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^[\s|:-]+$/.test(line)) continue
    const cells = splitRow(line)
    if (cells.length >= 2 && cells.some((c) => c.length > 0)) {
      rows.push(cells)
    }
  }
  return rows.length > 0 ? { headers, rows } : null
}

function isSplitTrainingTable(id: string, headers: string[]): boolean {
  if (id === 'U19-QA-T02') return false // vocabulary table
  const h0 = normalizeText(headers[0] ?? '')
  const h1 = normalizeText(headers[1] ?? '')
  if (h0 === 'الرقم' && /(سند|نص|معامله|نازله|سلوك|مساله|واقعه|مقطع)/.test(h1)) {
    return true
  }
  if (
    /(المعامله|المساله|النازله)/.test(h0) &&
    /(حكم|نوع|تكييف|تعليل)/.test(headers.slice(1).join(' '))
  ) {
    return true
  }
  return false
}

function cleanSanadTopic(rawTopic: string | null): string {
  if (!rawTopic) return 'تدريب على السندات الشرعية'
  const t = rawTopic.trim()
  if (t.startsWith('القسم الثالث') || t.startsWith('القسم الرابع')) return 'تحليل سند شرعي'
  if (t.length > 70) return 'تحليل سند شرعي'
  return t
}

function topicIsSanad(topic: string | null, passage: string | null): boolean {
  if (!topic) return false
  const cleanPassage = (passage ?? '').trim()
  if (
    cleanPassage &&
    cleanPassage !== 'proposed_qa_bank' &&
    cleanPassage !== 'bac_exam_bank' &&
    cleanPassage !== 'qa_bank_table'
  ) {
    return false
  }
  const t = topic.trim()
  return (
    t.length > 75 ||
    /[﴿«]/.test(t) ||
    /^(السند|السياق|جاء في|روى|عن\s|قال تعالى|قال رسول|نص المسألة)/.test(t)
  )
}

async function main() {
  const env = loadEnvLocal()
  const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY)

  const indexJson = JSON.parse(
    readFileSync(join(process.cwd(), 'source_of_truth', 'index.json'), 'utf8'),
  ) as Json
  const manifestEntries = Array.isArray(indexJson.units) ? (indexJson.units as Json[]) : []

  const blockSectionUpdates: { id: string; section_id: string | null }[] = []
  const blockDeletes: string[] = []
  const contentTableUpdates: {
    unitId: string
    position: number
    headerKey: string
    title: string
    section_id: string | null
    table_type: string
  }[] = []
  const distinctionTableUpdates: { id: string; section_id: string | null }[] = []

  const sanityPracticeFixes: { id: string; prompt?: string; text_id?: string }[] = []
  const qaTopicToPassageIds: { id: string; passage: string; topic: string }[] = []

  for (const entry of manifestEntries) {
    const unitId = String(entry.unit_id ?? '')
    const file = String(entry.file ?? '')
    if (!unitId || !file) continue
    const doc = JSON.parse(readFileSync(join(UNITS_DIR, file), 'utf8')) as Json
    const lesson = (doc.lesson ?? {}) as Json
    const rawSections = Array.isArray(lesson.sections) ? (lesson.sections as Json[]) : []
    const sections = buildSectionMeta(rawSections, unitId)

    const sectionByNode = new Map<string, string>()
    rawSections.forEach((sec, idx) => {
      const sid = resolveSectionId(sec, unitId, idx)
      if (Array.isArray(sec.node_ids)) {
        for (const nid of sec.node_ids) {
          if (typeof nid === 'string') sectionByNode.set(nid, sid)
        }
      }
    })

    const blocks = Array.isArray((lesson.narrative as Json | undefined)?.blocks)
      ? ((lesson.narrative as Json).blocks as Json[])
      : []

    const { keepIds, deleteIds } = assignBlocksToSections(blocks, unitId, sections, sectionByNode)
    for (const [id, sid] of keepIds) blockSectionUpdates.push({ id, section_id: sid })
    blockDeletes.push(...deleteIds)

    const blockTextBySection = new Map<string, string>()
    blocks.forEach((block, idx) => {
      const id = resolveBlockId(block, unitId, idx)
      const sid = keepIds.get(id)
      if (sid) {
        blockTextBySection.set(
          sid,
          `${blockTextBySection.get(sid) ?? ''}\n${String(block.text ?? '')}`,
        )
      }
    })

    const tables = Array.isArray(lesson.tables) ? (lesson.tables as Json[]) : []
    tables.forEach((table, tableIndex) => {
      const title = String(table.title ?? table.section ?? '')
      const sectionLabel = String(table.section ?? '')
      const rawType = String(table.table_type ?? 'structured_content')
      const header = Array.isArray(table.header)
        ? table.header.filter((c): c is string => typeof c === 'string')
        : []
      const headerKey = normalizeText(header.join(' | '))
      const rowsText = JSON.stringify(table.rows ?? [])
      const isMemSummary =
        sectionLabel.includes('القسم الثاني') ||
        rawType === 'memory_summary' ||
        rawType === 'memorization_summary'

      if (isMemSummary) {
        contentTableUpdates.push({
          unitId,
          position: tableIndex,
          headerKey,
          title,
          section_id: null,
          table_type: 'memorization_summary',
        })
      } else {
        const sid = assignTableSection(
          `${title} ${rowsText}`,
          header,
          Array.isArray(table.node_ids) ? (table.node_ids as string[]) : [],
          sections,
          sectionByNode,
          blockTextBySection,
        )
        contentTableUpdates.push({
          unitId,
          position: tableIndex,
          headerKey,
          title,
          section_id: sid,
          table_type: rawType,
        })
      }
    })

    const distinctionTables = Array.isArray(lesson.distinction_tables)
      ? (lesson.distinction_tables as Json[])
      : []
    for (const dt of distinctionTables) {
      const id = String(dt.id ?? '')
      const title = String(dt.title ?? '')
      const columns = Array.isArray(dt.columns)
        ? dt.columns.filter((c): c is string => typeof c === 'string')
        : []
      const nodeIds = Array.isArray(dt.node_ids)
        ? dt.node_ids.filter((c): c is string => typeof c === 'string')
        : []
      const sid = assignTableSection(
        `${title} ${JSON.stringify(dt.rows ?? [])}`,
        columns,
        nodeIds,
        sections,
        sectionByNode,
        blockTextBySection,
      )
      if (id) distinctionTableUpdates.push({ id, section_id: sid })
    }

    // Practice special fixes (U06-PB08, U11-CP-D07, U18-CP-D02)
    const assessment = (doc.assessment ?? {}) as Json
    if (unitId === 'U06') {
      const pb08 = (Array.isArray(assessment.practice) ? assessment.practice : []).find(
        (p) => (p as Json).id === 'U06-PB08',
      ) as Json | undefined
      const ct = (pb08?.comparison_table ?? {}) as Json
      const ctRows = Array.isArray(ct.rows) ? (ct.rows as string[][]) : []
      if (ctRows.length > 0) {
        const lines = ctRows.map((r, i) => `${i + 1}. ${r[1] ?? ''}`).filter(Boolean)
        sanityPracticeFixes.push({
          id: 'U06-PB08',
          prompt: `${String(pb08?.prompt ?? '')}\n\n${lines.join('\n')}`,
        })
      }
    }
    if (unitId === 'U18') {
      const cp02 = (Array.isArray(assessment.comprehension) ? assessment.comprehension : []).find(
        (p) => (p as Json).id === 'U18-CP-D02',
      ) as Json | undefined
      if (cp02) {
        const answerLines = String(cp02.model_answer ?? '')
          .split('\n')
          .map((l) => l.split('⬅')[0]?.trim() ?? '')
          .filter(Boolean)
        if (answerLines.length > 0) {
          sanityPracticeFixes.push({
            id: 'U18-CP-D02',
            prompt: `${String(cp02.prompt ?? '')}\n\n${answerLines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`,
          })
        }
      }
    }

    // QA non-table rows whose topic contains Sanad/quote
    const qaBank = Array.isArray(assessment.qa_bank) ? (assessment.qa_bank as Json[]) : []
    for (const q of qaBank) {
      const id = String(q.id ?? '')
      const qs = String(q.questions ?? q.question ?? '').trim()
      const topic = typeof q.title === 'string' ? q.title.trim() : null
      const ev = typeof q.evidence === 'string' ? q.evidence.trim() : null
      if (id && !qs.startsWith('|') && topicIsSanad(topic, ev)) {
        qaTopicToPassageIds.push({
          id,
          passage: topic ?? '',
          topic: 'تحليل سند شرعي',
        })
      }
    }
  }

  // Fetch live DB state for keyless practice + exam pipe-tables + U11 text ID
  const [
    { data: activePractice },
    { data: practiceKeys },
    { data: examQuestions },
    { data: subQuestions },
    { data: modelAnswers },
    { data: u11Texts },
  ] = await Promise.all([
    supabase.from('practice_items').select('id').eq('is_deleted', false),
    supabase.from('practice_answer_keys').select('practice_id'),
    supabase
      .from('exam_questions')
      .select('id, unit_id, kind, topic, passage, prompt, status, position')
      .eq('is_deleted', false),
    supabase.from('exam_sub_questions').select('id, question_id'),
    supabase.from('exam_model_answers').select('sub_question_id'),
    supabase
      .from('religious_texts')
      .select('id, body')
      .eq('unit_id', 'U11')
      .eq('is_deleted', false),
  ])

  const keySet = new Set((practiceKeys ?? []).map((k) => k.practice_id))
  const keylessPracticeIds = (activePractice ?? []).map((p) => p.id).filter((id) => !keySet.has(id))

  const u11MainText = (u11Texts ?? []).find((t) => stripDiacritics(t.body).includes('انقطع'))
  if (u11MainText) {
    sanityPracticeFixes.push({ id: 'U11-CP-D07', text_id: u11MainText.id })
  } else {
    sanityPracticeFixes.push({
      id: 'U11-CP-D07',
      prompt:
        'في الحديث: «إِذَا مَاتَ الإِنْسَانُ انْقَطَعَ عَنْهُ عَمَلُهُ إِلَّا مِنْ ثَلَاثَةٍ: إِلَّا مِنْ صَدَقَةٍ جَارِيَةٍ، أَوْ عِلْمٍ يُنْتَفَعُ بِهِ، أَوْ وَلَدٍ صَالِحٍ يَدْعُو لَهُ» [رواه مسلم].\nما هما الأسلوبان اللغويان البلاغيان اللذان يخدمان المعنى التشريعي؟',
    })
  }

  const maSet = new Set((modelAnswers ?? []).map((m) => m.sub_question_id))
  const subsByQuestion = new Map<string, string[]>()
  for (const sub of subQuestions ?? []) {
    const arr = subsByQuestion.get(sub.question_id) ?? []
    arr.push(sub.id)
    subsByQuestion.set(sub.question_id, arr)
  }

  const pipeParentsToDelete: string[] = []
  const stubQaToDelete: string[] = []
  const generatedExamQuestions: Json[] = []
  const generatedSubQuestions: Json[] = []
  const generatedModelAnswers: Json[] = []

  for (const eq of examQuestions ?? []) {
    const trimmedPrompt = eq.prompt.trim()
    // 1. Soft-delete useless "الإجابة النموذجية في جدول منهجي: [" table stubs
    if (
      eq.id === 'U01-QA-F03' ||
      eq.id === 'U06-QA-F05' ||
      eq.id === 'U06-QA-F06' ||
      eq.id === 'U06-QA-F08' ||
      eq.id === 'U19-QA-F02'
    ) {
      stubQaToDelete.push(eq.id)
      continue
    }

    // 2. Detect Markdown pipe-table rows without model answers
    const eqSubs = subsByQuestion.get(eq.id) ?? []
    const hasAnyMa = eqSubs.some((sid) => maSet.has(sid))
    if (trimmedPrompt.includes('|') && trimmedPrompt.includes('\n') && !hasAnyMa) {
      pipeParentsToDelete.push(eq.id)
      const parsed = parsePipeTable(trimmedPrompt)
      if (!parsed || !isSplitTrainingTable(eq.id, parsed.headers)) continue

      const startsWithNum = normalizeText(parsed.headers[0] ?? '') === 'الرقم'
      const sanadIdx = startsWithNum ? 1 : 0
      const sanadHeader = parsed.headers[sanadIdx] ?? 'السند'
      const answerHeaders = parsed.headers.slice(sanadIdx + 1)

      parsed.rows.forEach((cells, rowIdx) => {
        const sanad = cells[sanadIdx]?.trim() ?? ''
        const answerParts = answerHeaders
          .map((hdr, idx) => {
            const val = cells[sanadIdx + 1 + idx]?.trim() ?? ''
            return val ? `● ${hdr}: ${val}` : ''
          })
          .filter(Boolean)
        if (!sanad || answerParts.length === 0) return

        const childId = `${eq.id}-R${String(rowIdx + 1).padStart(2, '0')}`
        const subId = `${childId}-S01`
        const promptText = `حلّل ${sanadHeader.replace(/\(.*\)/, '').trim()} مبيّناً: ${answerHeaders.join('، ')}.`

        generatedExamQuestions.push({
          id: childId,
          unit_id: eq.unit_id,
          kind: 'extraction',
          year: null,
          topic: cleanSanadTopic(eq.topic),
          passage: sanad,
          prompt: promptText,
          methodology_tip: null,
          text_id: null,
          source: 'normalized_extraction_table',
          position: eq.position * 100 + rowIdx,
          status: eq.status,
          is_deleted: false,
        })
        generatedSubQuestions.push({
          id: subId,
          question_id: childId,
          label: null,
          command_verb: 'استخرج',
          prompt: promptText,
          node_ids: [],
          position: 0,
        })
        generatedModelAnswers.push({
          sub_question_id: subId,
          model_answer: answerParts.join('\n'),
          self_check_criteria: [],
        })
      })
    }
  }

  // Summary report
  console.log(`normalize-curriculum (${APPLY ? 'APPLY' : 'DRY-RUN'})`)
  console.log(`  lesson_blocks section_id updates:   ${blockSectionUpdates.length}`)
  console.log(`  lesson_blocks leaked Section 3/4:   ${blockDeletes.length}`)
  console.log(`  content_tables mapped/normalized:   ${contentTableUpdates.length}`)
  console.log(`  distinction_tables section mapped:  ${distinctionTableUpdates.length}`)
  console.log(`  practice_items keyless soft-delete: ${keylessPracticeIds.length}`)
  console.log(`  practice_items prompt/text fixes:   ${sanityPracticeFixes.length}`)
  console.log(`  exam_questions topic->passage fix:  ${qaTopicToPassageIds.length}`)
  console.log(`  exam_questions stub QAs to delete:  ${stubQaToDelete.length}`)
  console.log(`  exam_questions pipe tables delete:  ${pipeParentsToDelete.length}`)
  console.log(`  exam_questions split children add:  ${generatedExamQuestions.length}`)

  if (!APPLY) {
    console.log('\nSample table assignments (U01, U05, U14):')
    for (const sample of contentTableUpdates.filter((t) =>
      ['U01', 'U05', 'U14'].includes(t.unitId),
    )) {
      console.log(
        `  [${sample.unitId}] (${sample.table_type}) -> ${sample.section_id ?? 'INTRO/MEM'} :: ${sample.title.slice(0, 50)}`,
      )
    }
    console.log('\nSample split exam questions:')
    for (const q of generatedExamQuestions.slice(0, 5)) {
      console.log(`  ${String(q.id)} (${String(q.status)}): ${String(q.passage).slice(0, 55)}`)
    }
    return
  }

  // Apply updates safely in batches
  for (const b of blockSectionUpdates) {
    const { error } = await supabase
      .from('lesson_blocks')
      .update({ section_id: b.section_id, is_deleted: false })
      .eq('id', b.id)
    if (error) throw new Error(`lesson_blocks update ${b.id}: ${error.message}`)
  }

  for (let i = 0; i < blockDeletes.length; i += 100) {
    const batch = blockDeletes.slice(i, i + 100)
    const { error } = await supabase
      .from('lesson_blocks')
      .update({ is_deleted: true, section_id: null })
      .in('id', batch)
    if (error) throw new Error(`lesson_blocks soft-delete: ${error.message}`)
  }

  // Match content_tables accurately by (unit_id, position, header) from DB rows
  const { data: dbTables, error: dbTablesErr } = await supabase
    .from('content_tables')
    .select('id, unit_id, title, header, table_type, position')
    .order('position', { ascending: true })
  if (dbTablesErr) throw new Error(dbTablesErr.message)

  for (const row of dbTables ?? []) {
    const dbHeader = Array.isArray(row.header)
      ? row.header.filter((c): c is string => typeof c === 'string')
      : []
    const dbHeaderKey = normalizeText(dbHeader.join(' | '))
    const match =
      contentTableUpdates.find(
        (u) =>
          u.unitId === row.unit_id && u.position === row.position && u.headerKey === dbHeaderKey,
      ) ??
      contentTableUpdates.find(
        (u) =>
          u.unitId === row.unit_id &&
          u.headerKey === dbHeaderKey &&
          normalizeText(u.title) === normalizeText(row.title),
      )
    if (!match) continue
    const { error } = await supabase
      .from('content_tables')
      .update({ section_id: match.section_id, table_type: match.table_type })
      .eq('id', row.id)
    if (error) throw new Error(`content_tables update ${row.id}: ${error.message}`)
  }

  for (const dt of distinctionTableUpdates) {
    const { error } = await supabase
      .from('distinction_tables')
      .update({ section_id: dt.section_id })
      .eq('id', dt.id)
    if (error) throw new Error(`distinction_tables update ${dt.id}: ${error.message}`)
  }

  if (keylessPracticeIds.length > 0) {
    for (let i = 0; i < keylessPracticeIds.length; i += 100) {
      const { error } = await supabase
        .from('practice_items')
        .update({ is_deleted: true })
        .in('id', keylessPracticeIds.slice(i, i + 100))
      if (error) throw new Error(`practice_items delete: ${error.message}`)
    }
  }

  for (const fix of sanityPracticeFixes) {
    const patch: Json = {}
    if (fix.prompt) patch.prompt = fix.prompt
    if (fix.text_id) patch.text_id = fix.text_id
    const { error } = await supabase.from('practice_items').update(patch).eq('id', fix.id)
    if (error) throw new Error(`practice_items fix ${fix.id}: ${error.message}`)
  }

  // Specific exam question fixes (U09-X-D01, U09-X-D01P2, U12-QA-S02-S01)
  await supabase
    .from('exam_questions')
    .update({
      passage: 'السند: قوله تعالى: ﴿فَاعْتَبِرُوا يَا أُولِي الْأَبْصَارِ﴾ [الحشر: 2].',
      year: 2011,
    })
    .eq('id', 'U09-X-D01P2')

  await supabase.from('exam_questions').update({ year: 2015 }).eq('id', 'U09-X-D01')

  const { data: u09Ans } = await supabase
    .from('exam_model_answers')
    .select('sub_question_id, model_answer')
    .like('sub_question_id', 'U09-X-D01%')
  for (const row of u09Ans ?? []) {
    if (row.sub_question_id.startsWith('U09-X-D01P2')) continue
    if (row.model_answer.includes('بكالوريا 2011')) {
      const cleaned = row.model_answer.replace(/\s*●\s*بكالوريا 2011:[\s\S]*$/, '').trim()
      await supabase
        .from('exam_model_answers')
        .update({ model_answer: cleaned })
        .eq('sub_question_id', row.sub_question_id)
    }
  }

  // Missing answer for U12-QA-S02-S01
  const u12S02Answer = [
    '● الابن المتوفى في الحادث: لا يرث لوجود مانع «الشك في أسبقية الوفاة» وجهل المتقدم من المتأخر.',
    '● الزوجة: ترث لتوفر سبب «الزواج الصحيح» وتحقق شروط الإرث وانتفاء الموانع.',
    '● الجنين: لا يرث لوجود مانع «عدم الاستهلال» لخروجه ميتاً.',
    '● الابن المتلاعب بالمكابح: لا يرث لوجود مانع «القتل العمدي» لقوله ﷺ: «القاتل لا يرث».',
    '● الابن المرتد: لا يرث لوجود مانع «الكفر واختلاف الدين» لقوله ﷺ: «لا يرث المسلم الكافر».',
    '● الأخ الشقيق: يرث لتوفر سبب «النسب الحقيقي» (عصبة يأخذ الباقي بعد فرض الزوجة لعدم وجود حاجب).',
    '● الخال: لا يرث لأنه ليس من الورثة الشرعيين الخمسة عشر، بل من ذوي الأرحام.',
  ].join('\n')

  await supabase.from('exam_model_answers').upsert(
    {
      sub_question_id: 'U12-QA-S02-S01',
      model_answer: u12S02Answer,
      self_check_criteria: [],
    },
    { onConflict: 'sub_question_id' },
  )

  for (const item of qaTopicToPassageIds) {
    const { error } = await supabase
      .from('exam_questions')
      .update({ passage: item.passage, topic: item.topic })
      .eq('id', item.id)
    if (error) throw new Error(`exam_questions topic->passage ${item.id}: ${error.message}`)
  }

  for (let i = 0; i < generatedExamQuestions.length; i += 100) {
    const { error } = await supabase
      .from('exam_questions')
      .upsert(generatedExamQuestions.slice(i, i + 100), { onConflict: 'id' })
    if (error) throw new Error(`upsert split exam_questions: ${error.message}`)
  }

  for (let i = 0; i < generatedSubQuestions.length; i += 100) {
    const { error } = await supabase
      .from('exam_sub_questions')
      .upsert(generatedSubQuestions.slice(i, i + 100), { onConflict: 'id' })
    if (error) throw new Error(`upsert split exam_sub_questions: ${error.message}`)
  }

  for (let i = 0; i < generatedModelAnswers.length; i += 100) {
    const { error } = await supabase
      .from('exam_model_answers')
      .upsert(generatedModelAnswers.slice(i, i + 100), { onConflict: 'sub_question_id' })
    if (error) throw new Error(`upsert split exam_model_answers: ${error.message}`)
  }

  const allDeleteExamIds = [...stubQaToDelete, ...pipeParentsToDelete]
  for (let i = 0; i < allDeleteExamIds.length; i += 100) {
    const { error } = await supabase
      .from('exam_questions')
      .update({ is_deleted: true })
      .in('id', allDeleteExamIds.slice(i, i + 100))
    if (error) throw new Error(`soft-delete exam_questions: ${error.message}`)
  }

  console.log('Applied curriculum normalization successfully!')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
