/**
 * Verified Interactive Practice Generator for Diraya (منصة دراية).
 *
 * Strictly derives `categorization`, `matching`, `word_bank`, and `true_false`
 * exercises ONLY from verified PostgreSQL curriculum records without altering
 * Qur'anic verses, Hadiths, or inventing content outside official units.
 *
 * Usage:
 *   bun scripts/generate-interactive-practice.ts                # Dry-run across all 18 units
 *   bun scripts/generate-interactive-practice.ts --unit=U01     # Dry-run for single unit
 *   bun scripts/generate-interactive-practice.ts --apply        # Insert idempotently into Supabase
 */
import { createClient } from '@supabase/supabase-js'
import { isValidInteractivePair } from '../src/features/learning/logic/interactive-practice'

const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const UNIT_FILTER = process.argv.find((arg) => arg.startsWith('--unit='))?.split('=')[1]
const SOURCE_TAG = 'curriculum_generated_interactive'

type UnitRow = { id: string; title_ar: string; position: number }
type NodeRow = {
  id: string
  unit_id: string
  section_id: string | null
  title: string
  core_summary: string | null
}
type TableRow = {
  id: string
  unit_id: string
  section_id: string | null
  title: string
  table_type: string
  header: string[]
  rows: string[][]
  node_ids: string[] | null
}
type DistinctionRow = {
  id: string
  unit_id: string
  section_id: string | null
  title: string
  columns: string[]
  rows: Record<string, string>[] | string[][]
  golden_rule: string | null
  node_ids: string[] | null
}
type MemorizationRow = {
  id: string
  unit_id: string
  section_id: string | null
  title: string | null
  body: string
  hidden_phrases: string[] | null
  node_ids: string[] | null
}
type FlashcardRow = {
  id: string
  unit_id: string
  front: string
  back: string
  card_type: string | null
  node_ids: string[] | null
}

type GeneratedPractice = {
  item: {
    id: string
    unit_id: string
    kind: 'practice'
    prompt: string
    skill: string
    difficulty: number
    selection_mode: 'categorization' | 'matching' | 'word_bank' | 'true_false'
    interaction_data: Record<string, unknown> | null
    primary_node_id: string | null
    secondary_node_ids: string[]
    counts_for_mastery: boolean
    source: string
    position: number
    status: 'published'
    is_deleted: false
  }
  choices: { practice_id: string; choice_id: string; body: string; position: number }[]
  answerKey: {
    practice_id: string
    correct_choice_ids: string[]
    model_answer: string | null
    answer_spec: Record<string, unknown> | null
    self_check_criteria: string[]
    explanation: string
  }
}

function cleanBullet(text: string): string {
  const cleaned = text
    .replace(/^[\s●▪•\-–—]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (/^\d+\.\s+/.test(cleaned) && !/\s2\.\s+/.test(cleaned)) {
    return cleaned.replace(/^\d+\.\s*/, '').trim()
  }
  return cleaned
}

function containsSacredDelimiters(text: string): boolean {
  return /[﴿﴾]|ﷺ/.test(text) || /قال\s+تعالى|قال\s+رسول\s+الله/.test(text)
}

function cleanLabel(header: string): string {
  return header
    .replace(/ـ+/g, '')
    .replace(/^(المرتبة\s*\d+|أولاً|ثانياً|ثالثاً|رابعاً|خامساً)\s*:\s*/i, '')
    .replace(/^\d+\.\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeText(value: string): string {
  return value
    .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

function containsHeaderHint(cellText: string, headerLabel: string): boolean {
  const cleanCell = normalizeText(cellText)
  const cleanHead = normalizeText(headerLabel)
    .replace(/\(.*?\)/g, '')
    .trim()
  if (cleanHead.length < 4) return false
  const headWords = cleanHead.split(' ').filter((w) => w.length >= 4)
  if (headWords.length === 0) return false
  return headWords.every((w) => cleanCell.includes(w))
}

function isAsymmetricKeyHeader(col0: string, col1: string): boolean {
  const joined = normalizeText(`${col0} ${col1}`)
  return /الشرح|الموشر|الدال|السبب|العلاج|الوسيله|الاثر|جانب|وجه|التوضيح/.test(joined)
}

function splitCellItems(cell: string): string[] {
  if (/[•▪\n]/.test(cell)) {
    return cell
      .split(/[•▪\n]+/)
      .map((part) => cleanBullet(part))
      .filter((part) => part.length >= 6 && part.length <= 115)
  }
  const single = cleanBullet(cell)
  return single.length >= 6 && single.length <= 115 ? [single] : []
}

function isOutlineTable(title: string, headers: readonly string[]): boolean {
  if (/ملخص|الهيكلي|التدرج/.test(title)) return true
  const joined = headers.join(' ')
  if (/\sو\d+\./.test(joined)) return true
  if (/النص والراوي|مفهوم\s+.*منزلت|أهمية العقل|نظرة الإسلام/.test(joined)) return true
  return false
}

function normalizeDistinctionRows(columns: string[], rawRows: unknown): string[][] {
  if (!Array.isArray(rawRows)) return []
  return rawRows
    .map((row) => {
      if (Array.isArray(row)) return row.map((cell) => String(cell ?? '').trim())
      if (typeof row === 'object' && row !== null) {
        const record = row as Record<string, unknown>
        return columns.map((col) => String(record[col] ?? '').trim())
      }
      return []
    })
    .filter((cells) => cells.length === columns.length)
}

function pickPrimaryNode(
  candidateNodeIds: readonly (string | null | undefined)[],
  unitNodes: readonly NodeRow[],
): { primary: string | null; secondary: string[] } {
  const validIds = new Set(unitNodes.map((n) => n.id))
  const found = candidateNodeIds.filter((id): id is string => Boolean(id && validIds.has(id)))
  const fallback = unitNodes[0]?.id ?? null
  const primary = found[0] ?? fallback
  const secondary = [...new Set(found.slice(1))]
  return { primary, secondary }
}

function generateForUnit(input: {
  unit: UnitRow
  nodes: NodeRow[]
  tables: TableRow[]
  distinctions: DistinctionRow[]
  memorization: MemorizationRow[]
  flashcards: FlashcardRow[]
  basePosition: number
}): GeneratedPractice[] {
  const { unit, nodes, tables, distinctions, memorization, flashcards } = input
  const results: GeneratedPractice[] = []
  let pos = input.basePosition
  let seq = 1

  const nextId = (kindTag: string) => `${unit.id}-INT-${kindTag}-${String(seq++).padStart(2, '0')}`

  const binaryContrastPairs: {
    catA: string
    catB: string
    itemA: string
    itemB: string
    nodeId: string | null
  }[] = []
  const seenCatKeys = new Set<string>()

  // 1. Categorization from clean parallel-column content tables (multi-row or bullet-expanded single row)
  let catCount = 0
  for (const tbl of tables) {
    if (catCount >= 2) break
    if (!Array.isArray(tbl.header) || tbl.header.length < 2 || tbl.header.length > 3) continue
    if (!Array.isArray(tbl.rows) || tbl.rows.length === 0) continue
    if (tbl.table_type === 'memorization_summary') continue
    if (isOutlineTable(tbl.title, tbl.header)) continue
    if (isAsymmetricKeyHeader(tbl.header[0] ?? '', tbl.header[1] ?? '')) continue

    const categories = tbl.header.map((h, idx) => ({
      id: `c${idx + 1}`,
      label: cleanLabel(h),
    }))
    if (categories.some((c) => c.label.length < 3 || c.label.length > 55)) continue
    const sigKey = categories
      .map((c) => normalizeText(c.label).slice(0, 12))
      .sort()
      .join('|')
    if (seenCatKeys.has(sigKey)) continue

    const items: { id: string; text: string }[] = []
    const mapping: Record<string, string> = {}
    const seenNorm = new Set<string>()
    let itemIdx = 1

    for (const row of tbl.rows) {
      if (!Array.isArray(row)) continue
      for (let colIdx = 0; colIdx < categories.length; colIdx++) {
        const cat = categories[colIdx]
        if (!cat) continue
        const candidates = splitCellItems(String(row[colIdx] ?? ''))
        for (const cell of candidates) {
          const norm = normalizeText(cell)
          if (seenNorm.has(norm) || containsHeaderHint(cell, cat.label)) continue
          seenNorm.add(norm)
          const itemId = `i${itemIdx++}`
          items.push({ id: itemId, text: cell })
          mapping[itemId] = cat.id
          if (items.length >= 6) break
        }
        if (items.length >= 6) break
      }
      if (items.length >= 6) break
    }

    if (items.length < 4) continue
    const catsUsed = new Set(Object.values(mapping))
    if (catsUsed.size < 2) continue

    const interactionData = {
      mode: 'categorization' as const,
      categories,
      items,
    }
    const answerSpec = { mapping }
    if (!isValidInteractivePair('categorization', interactionData, answerSpec)) continue
    seenCatKeys.add(sigKey)

    const nodeRefs = pickPrimaryNode(tbl.node_ids ?? [], nodes)
    if (categories.length === 2) {
      const [categoryA, categoryB] = categories
      const aItem = items.find((it) => mapping[it.id] === 'c1')?.text
      const bItem = items.find((it) => mapping[it.id] === 'c2')?.text
      if (categoryA && categoryB && aItem && bItem && aItem.length <= 85 && bItem.length <= 85) {
        binaryContrastPairs.push({
          catA: categoryA.label,
          catB: categoryB.label,
          itemA: aItem,
          itemB: bItem,
          nodeId: nodeRefs.primary,
        })
      }
    }

    const id = nextId('CAT')
    results.push({
      item: {
        id,
        unit_id: unit.id,
        kind: 'practice',
        prompt: `صنّف العبارات التالية في مكانها الصحيح (${categories.map((c) => c.label).join(' / ')}):`,
        skill: 'تصنيف',
        difficulty: 2,
        selection_mode: 'categorization',
        interaction_data: interactionData,
        primary_node_id: nodeRefs.primary,
        secondary_node_ids: nodeRefs.secondary,
        counts_for_mastery: true,
        source: SOURCE_TAG,
        position: pos++,
        status: 'published',
        is_deleted: false,
      },
      choices: [],
      answerKey: {
        practice_id: id,
        correct_choice_ids: [],
        model_answer: null,
        answer_spec: answerSpec,
        self_check_criteria: [],
        explanation: `تمييز وتصنيف دقيق مستخرج من جدول الدرس المعتمد (${unit.title_ar}).`,
      },
    })
    catCount++
  }

  // 2. Categorization / True-False contrasts from distinction_tables
  let distTrueFalseCount = 0
  for (const dt of distinctions) {
    if (!Array.isArray(dt.columns) || dt.columns.length < 3) continue
    const matrix = normalizeDistinctionRows(dt.columns, dt.rows)
    if (matrix.length < 2) continue

    const catCols = dt.columns.slice(1).map((c) => cleanLabel(c))
    if (catCols.some((c) => c.length < 3 || c.length > 55)) continue
    const firstCategoryColumn = catCols[0]
    const secondCategoryColumn = catCols[1]
    if (!firstCategoryColumn || !secondCategoryColumn) continue

    if (catCount < 2 && catCols.length <= 3) {
      const categories = catCols.map((label, idx) => ({ id: `c${idx + 1}`, label }))
      const items: { id: string; text: string }[] = []
      const mapping: Record<string, string> = {}
      const seenCell = new Set<string>()
      let itemIdx = 1

      for (const row of matrix) {
        const aspect = cleanBullet(row[0] ?? '')
        if (!aspect || aspect.length > 40) continue
        const rowCells = row.slice(1).map((c) => cleanBullet(c))
        const rowDistinct = new Set(rowCells.map(normalizeText)).size === rowCells.length
        if (!rowDistinct) continue

        for (let cIdx = 0; cIdx < categories.length; cIdx++) {
          const val = rowCells[cIdx] ?? ''
          const cat = categories[cIdx]
          if (!cat || val.length < 8 || val.length > 95) continue
          if (containsHeaderHint(val, cat.label)) continue
          const labeledText = `${aspect}: ${val}`
          const norm = normalizeText(labeledText)
          if (seenCell.has(norm) || labeledText.length > 130) continue
          seenCell.add(norm)
          const itemId = `i${itemIdx++}`
          items.push({ id: itemId, text: labeledText })
          mapping[itemId] = cat.id
          if (items.length >= 6) break
        }
        if (items.length >= 6) break
      }

      if (items.length >= 4 && new Set(Object.values(mapping)).size >= 2) {
        const interactionData = { mode: 'categorization' as const, categories, items }
        const answerSpec = { mapping }
        if (isValidInteractivePair('categorization', interactionData, answerSpec)) {
          const nodeRefs = pickPrimaryNode(dt.node_ids ?? [], nodes)
          const id = nextId('CAT')
          results.push({
            item: {
              id,
              unit_id: unit.id,
              kind: 'practice',
              prompt: `افرز الخصائص التالية وارجع كل خاصية إلى المفهوم المناسب (${catCols.join(' / ')}):`,
              skill: 'تمييز وتصنيف',
              difficulty: 2,
              selection_mode: 'categorization',
              interaction_data: interactionData,
              primary_node_id: nodeRefs.primary,
              secondary_node_ids: nodeRefs.secondary,
              counts_for_mastery: true,
              source: SOURCE_TAG,
              position: pos++,
              status: 'published',
              is_deleted: false,
            },
            choices: [],
            answerKey: {
              practice_id: id,
              correct_choice_ids: [],
              model_answer: null,
              answer_spec: answerSpec,
              self_check_criteria: [],
              explanation:
                dt.golden_rule?.trim() || `جدول الفروق الجوهرية بين ${catCols.join(' و')}.`,
            },
          })
          catCount++
        }
      }
    }

    for (const row of matrix) {
      if (distTrueFalseCount >= 2) break
      const aspect = cleanBullet(row[0] ?? '')
      const v0 = cleanBullet(row[1] ?? '')
      const v1 = cleanBullet(row[2] ?? '')
      if (!aspect || v0.length < 10 || v1.length < 10 || v0.length > 110 || v1.length > 110)
        continue
      if (normalizeText(v0) === normalizeText(v1)) continue
      if (
        containsHeaderHint(v0, firstCategoryColumn) ||
        containsHeaderHint(v1, secondCategoryColumn)
      )
        continue

      const nodeRefs = pickPrimaryNode(dt.node_ids ?? [], nodes)
      const makeFalse = distTrueFalseCount === 0
      const targetCol = firstCategoryColumn
      const statement = makeFalse
        ? `في «${targetCol}» من حيث (${aspect}): ${v1}`
        : `في «${targetCol}» من حيث (${aspect}): ${v0}`
      const id = nextId('TF')
      results.push({
        item: {
          id,
          unit_id: unit.id,
          kind: 'practice',
          prompt: `صواب أم خطأ: ${statement}`,
          skill: 'نقد وتمييز',
          difficulty: 2,
          selection_mode: 'true_false',
          interaction_data: null,
          primary_node_id: nodeRefs.primary,
          secondary_node_ids: nodeRefs.secondary,
          counts_for_mastery: true,
          source: SOURCE_TAG,
          position: pos++,
          status: 'published',
          is_deleted: false,
        },
        choices: [
          { practice_id: id, choice_id: 'true', body: 'صواب', position: 0 },
          { practice_id: id, choice_id: 'false', body: 'خطأ', position: 1 },
        ],
        answerKey: {
          practice_id: id,
          correct_choice_ids: [makeFalse ? 'false' : 'true'],
          model_answer: null,
          answer_spec: null,
          self_check_criteria: [],
          explanation: makeFalse
            ? `خطأ؛ هذه العبارة تخص «${secondCategoryColumn}»، أما «${targetCol}» من حيث ${aspect}: ${v0}.`
            : `صحيح؛ فالمقرر في «${targetCol}» من حيث (${aspect}): ${v0}.`,
        },
      })
      distTrueFalseCount++
    }
  }

  // 3. Matching from asymmetric 2-col tables OR scriptural-evidence flashcards OR knowledge nodes
  let matchCount = 0
  for (const tbl of tables) {
    if (matchCount >= 1) break
    if (!Array.isArray(tbl.header) || tbl.header.length < 2 || !Array.isArray(tbl.rows)) continue
    if (!isAsymmetricKeyHeader(tbl.header[0] ?? '', tbl.header[1] ?? '')) continue
    if (tbl.rows.length < 3) continue

    const left: { id: string; text: string }[] = []
    const right: { id: string; text: string }[] = []
    const pairs: Record<string, string> = {}
    const seenL = new Set<string>()
    const seenR = new Set<string>()
    let idx = 1

    for (const row of tbl.rows) {
      if (!Array.isArray(row) || row.length < 2) continue
      const lText = cleanBullet(String(row[0] ?? ''))
      const rText = cleanBullet(String(row[1] ?? ''))
      if (lText.length < 5 || rText.length < 5 || lText.length > 140 || rText.length > 180) continue
      if (seenL.has(normalizeText(lText)) || seenR.has(normalizeText(rText))) continue
      seenL.add(normalizeText(lText))
      seenR.add(normalizeText(rText))
      const lid = `l${idx}`
      const rid = `r${idx}`
      left.push({ id: lid, text: lText })
      right.push({ id: rid, text: rText })
      pairs[lid] = rid
      idx++
      if (left.length >= 4) break
    }

    if (left.length >= 3) {
      const shuffledRight = [...right].sort((a, b) => a.text.localeCompare(b.text, 'ar'))
      const interactionData = { mode: 'matching' as const, left, right: shuffledRight }
      const answerSpec = { pairs }
      if (isValidInteractivePair('matching', interactionData, answerSpec)) {
        const nodeRefs = pickPrimaryNode(tbl.node_ids ?? [], nodes)
        const id = nextId('MAT')
        results.push({
          item: {
            id,
            unit_id: unit.id,
            kind: 'practice',
            prompt: `اربط كل عنصر في القائمة الأولى (${cleanLabel(tbl.header[0] ?? '')}) بما يوافقه في القائمة الثانية (${cleanLabel(tbl.header[1] ?? '')}):`,
            skill: 'ربط ومطابقة',
            difficulty: 2,
            selection_mode: 'matching',
            interaction_data: interactionData,
            primary_node_id: nodeRefs.primary,
            secondary_node_ids: nodeRefs.secondary,
            counts_for_mastery: true,
            source: SOURCE_TAG,
            position: pos++,
            status: 'published',
            is_deleted: false,
          },
          choices: [],
          answerKey: {
            practice_id: id,
            correct_choice_ids: [],
            model_answer: null,
            answer_spec: answerSpec,
            self_check_criteria: [],
            explanation: `مطابقة مباشرة مستمدة من جدول (${unit.title_ar}) المعتمد.`,
          },
        })
        matchCount++
      }
    }
  }

  // Fallback Matching from scriptural evidence cards (Ayah/Hadith -> principle/concept it proves)
  if (matchCount === 0) {
    const evidencePairs = flashcards
      .map((fc) => {
        const front = fc.front.trim()
        const back = fc.back.trim()
        const conceptMatch = front.match(
          /^ما (?:الدليل القرآني|الشاهد النبوي العملي|الآية الكريمة|الحديث).*?(?:على أن |على |الدال على )(.+?)؟?$/,
        )
        const quoteMatch = back.match(/(﴿[^﴾]{12,180}﴾|«[^»]{12,180}»)/)
        const conceptText = conceptMatch?.[1]
        const quote = quoteMatch?.[1]?.trim()
        if (!conceptText || !quote) return null
        const concept = cleanBullet(conceptText)
          .replace(/^أن\s+/, '')
          .trim()
        if (concept.length < 8 || concept.length > 90) return null
        return { quote, concept, nodeIds: fc.node_ids ?? [] }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const deduped: typeof evidencePairs = []
    const seenQ = new Set<string>()
    const seenC = new Set<string>()
    for (const p of evidencePairs) {
      if (seenQ.has(normalizeText(p.quote)) || seenC.has(normalizeText(p.concept))) continue
      seenQ.add(normalizeText(p.quote))
      seenC.add(normalizeText(p.concept))
      deduped.push(p)
      if (deduped.length >= 4) break
    }

    if (deduped.length >= 3) {
      const left = deduped.map((p, i) => ({ id: `l${i + 1}`, text: p.quote }))
      const right = deduped.map((p, i) => ({ id: `r${i + 1}`, text: p.concept }))
      const pairs: Record<string, string> = {}
      left.forEach((item, index) => {
        const match = right[index]
        if (match) pairs[item.id] = match.id
      })
      const shuffledRight = [...right].sort((a, b) => a.text.localeCompare(b.text, 'ar'))
      const interactionData = { mode: 'matching' as const, left, right: shuffledRight }
      const answerSpec = { pairs }
      if (isValidInteractivePair('matching', interactionData, answerSpec)) {
        const nodeRefs = pickPrimaryNode(deduped[0]?.nodeIds ?? [], nodes)
        const id = nextId('MAT')
        results.push({
          item: {
            id,
            unit_id: unit.id,
            kind: 'practice',
            prompt: `اربط كل دليل شرعي مما يلي بالمعنى أو الحكم الذي يستدل به في وحدة «${unit.title_ar}»:`,
            skill: 'الاستدلال والربط',
            difficulty: 2,
            selection_mode: 'matching',
            interaction_data: interactionData,
            primary_node_id: nodeRefs.primary,
            secondary_node_ids: nodeRefs.secondary,
            counts_for_mastery: true,
            source: SOURCE_TAG,
            position: pos++,
            status: 'published',
            is_deleted: false,
          },
          choices: [],
          answerKey: {
            practice_id: id,
            correct_choice_ids: [],
            model_answer: null,
            answer_spec: answerSpec,
            self_check_criteria: [],
            explanation: 'ربط صحيح بين النصوص الشرعية المقررة ومدلولاتها العلمية.',
          },
        })
        matchCount++
      }
    }
  }

  // Fallback Matching from definition / summary flashcards
  if (matchCount === 0) {
    const candidates = flashcards
      .map((fc) => {
        const q = fc.front.trim()
        const m =
          q.match(/^ما (?:هو |هي )?(?:المقصود بـ|تعريف)\s*['«"]?([^'»"؟]+)['»"]?/) ??
          q.match(/^ما هو التعريف (?:اللغوي|الاصطلاحي) (?:لـ|لمصطلح)\s*['«"]?([^'»"؟]+)['»"]?/) ??
          q.match(/^عرّف\s+['«"]?([^'»"؟.]+)['»"]?/)
        const term = m?.[1]?.trim()
        const backClean = cleanBullet(fc.back)
        if (!term || term.length < 4 || term.length > 65) return null
        if (backClean.length < 15 || backClean.length > 165) return null
        if (containsHeaderHint(backClean, term)) return null
        return { term, backClean, nodeIds: fc.node_ids ?? [] }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const uniquePairs: typeof candidates = []
    const seenT = new Set<string>()
    const seenB = new Set<string>()
    for (const c of candidates) {
      if (seenT.has(normalizeText(c.term)) || seenB.has(normalizeText(c.backClean))) continue
      seenT.add(normalizeText(c.term))
      seenB.add(normalizeText(c.backClean))
      uniquePairs.push(c)
      if (uniquePairs.length >= 4) break
    }

    if (uniquePairs.length >= 3) {
      const left = uniquePairs.map((p, i) => ({ id: `l${i + 1}`, text: p.term }))
      const right = uniquePairs.map((p, i) => ({ id: `r${i + 1}`, text: p.backClean }))
      const pairs: Record<string, string> = {}
      left.forEach((item, index) => {
        const match = right[index]
        if (match) pairs[item.id] = match.id
      })
      const shuffledRight = [...right].sort((a, b) => a.text.localeCompare(b.text, 'ar'))
      const interactionData = { mode: 'matching' as const, left, right: shuffledRight }
      const answerSpec = { pairs }
      if (isValidInteractivePair('matching', interactionData, answerSpec)) {
        const nodeRefs = pickPrimaryNode(uniquePairs[0]?.nodeIds ?? [], nodes)
        const id = nextId('MAT')
        results.push({
          item: {
            id,
            unit_id: unit.id,
            kind: 'practice',
            prompt: `اربط كل مفهوم من مفاهيم «${unit.title_ar}» بتعريفه أو بيانه الصحيح:`,
            skill: 'ربط المفاهيم',
            difficulty: 2,
            selection_mode: 'matching',
            interaction_data: interactionData,
            primary_node_id: nodeRefs.primary,
            secondary_node_ids: nodeRefs.secondary,
            counts_for_mastery: true,
            source: SOURCE_TAG,
            position: pos++,
            status: 'published',
            is_deleted: false,
          },
          choices: [],
          answerKey: {
            practice_id: id,
            correct_choice_ids: [],
            model_answer: null,
            answer_spec: answerSpec,
            self_check_criteria: [],
            explanation: 'ربط مباشر بين المصطلح وتحديده العلمي المعتمد في الدرس.',
          },
        })
        matchCount++
      }
    }
  }

  // Fallback Matching from distinct concise knowledge_nodes (up to 260 chars complete summary)
  if (matchCount === 0 && nodes.length >= 3) {
    const cleanNodes = nodes
      .map((n) => ({
        id: n.id,
        title: cleanBullet(n.title)
          .replace(/^.*:\s*/, '')
          .trim(),
        summary: cleanBullet(n.core_summary ?? ''),
      }))
      .filter(
        (n) =>
          n.title.length >= 4 &&
          n.title.length <= 65 &&
          n.summary.length >= 18 &&
          n.summary.length <= 265 &&
          normalizeText(n.title) !== normalizeText(n.summary) &&
          !containsHeaderHint(n.summary, n.title),
      )
      .slice(0, 4)

    if (cleanNodes.length >= 3) {
      const left = cleanNodes.map((n, i) => ({ id: `l${i + 1}`, text: n.title }))
      const right = cleanNodes.map((n, i) => ({ id: `r${i + 1}`, text: n.summary }))
      const pairs: Record<string, string> = {}
      left.forEach((item, index) => {
        const match = right[index]
        if (match) pairs[item.id] = match.id
      })
      const shuffledRight = [...right].sort((a, b) => a.text.localeCompare(b.text, 'ar'))
      const interactionData = { mode: 'matching' as const, left, right: shuffledRight }
      const answerSpec = { pairs }
      if (isValidInteractivePair('matching', interactionData, answerSpec)) {
        const id = nextId('MAT')
        results.push({
          item: {
            id,
            unit_id: unit.id,
            kind: 'practice',
            prompt: `طابق بين العنصر الأساسي في وحدة «${unit.title_ar}» وخلاصته العلمية:`,
            skill: 'ربط ومطابقة',
            difficulty: 2,
            selection_mode: 'matching',
            interaction_data: interactionData,
            primary_node_id: cleanNodes[0]?.id ?? null,
            secondary_node_ids: cleanNodes.slice(1).map((n) => n.id),
            counts_for_mastery: true,
            source: SOURCE_TAG,
            position: pos++,
            status: 'published',
            is_deleted: false,
          },
          choices: [],
          answerKey: {
            practice_id: id,
            correct_choice_ids: [],
            model_answer: null,
            answer_spec: answerSpec,
            self_check_criteria: [],
            explanation: 'مطابقة بين عناصر المحاور وخلاصاتها العلمية الدقيقة.',
          },
        })
        matchCount++
      }
    }
  }

  // 4. Word Bank (أكمل الفراغات — بنك الكلمات) from non-scripture definitions/hidden_phrases
  let wbCount = 0
  const distractorPool = [
    ...new Set(
      nodes
        .map((n) =>
          cleanBullet(n.title)
            .replace(/^.*:\s*/, '')
            .trim(),
        )
        .filter((t) => {
          const wordLen = t.split(' ').length
          return wordLen >= 1 && wordLen <= 4 && t.length >= 4 && t.length <= 32
        }),
    ),
  ]

  for (const mem of memorization) {
    if (wbCount >= 2) break
    const rawLines = mem.body
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    const phrases = (mem.hidden_phrases ?? []).filter(
      (p) => p.trim().length >= 3 && p.trim().length <= 45,
    )
    if (phrases.length === 0) continue

    for (const line of rawLines) {
      if (containsSacredDelimiters(line)) continue
      if (/مثل:|كـ|من أمثلة/.test(line)) continue
      if (line.length < 40 || line.length > 220) continue
      const hitPhrases = phrases.filter((p) => line.includes(p))
      if (hitPhrases.length === 0) continue

      let template = cleanBullet(line)
      const chosenBlanks: string[] = []
      for (const phrase of hitPhrases.slice(0, 2)) {
        if (!template.includes(phrase)) continue
        template = template.replace(phrase, '{{blank}}')
        chosenBlanks.push(phrase.trim())
      }
      if (chosenBlanks.length === 0) continue

      const extraDistractors = distractorPool
        .filter((d) => !chosenBlanks.includes(d) && !template.includes(d))
        .slice(0, 3)
      if (chosenBlanks.length + extraDistractors.length < 3) continue
      const bank = [...chosenBlanks, ...extraDistractors].sort((a, b) => a.localeCompare(b, 'ar'))
      const interactionData = {
        mode: 'word_bank' as const,
        blanksCount: chosenBlanks.length,
        bank,
        template,
      }
      const answerSpec = { blanks: chosenBlanks }
      if (!isValidInteractivePair('word_bank', interactionData, answerSpec)) continue

      const nodeRefs = pickPrimaryNode(mem.node_ids ?? [], nodes)
      const id = nextId('WB')
      results.push({
        item: {
          id,
          unit_id: unit.id,
          kind: 'practice',
          prompt: `أكمل الفراغ في التعريف أو القاعدة التالية من بنك الكلمات (${mem.title ?? unit.title_ar}):`,
          skill: 'ضبط المصطلح',
          difficulty: 1,
          selection_mode: 'word_bank',
          interaction_data: interactionData,
          primary_node_id: nodeRefs.primary,
          secondary_node_ids: nodeRefs.secondary,
          counts_for_mastery: true,
          source: SOURCE_TAG,
          position: pos++,
          status: 'published',
          is_deleted: false,
        },
        choices: [],
        answerKey: {
          practice_id: id,
          correct_choice_ids: [],
          model_answer: null,
          answer_spec: answerSpec,
          self_check_criteria: [],
          explanation: `الصياغة الدقيقة: ${cleanBullet(line)}`,
        },
      })
      wbCount++
      break
    }
  }

  // Fallback Word Bank from clean concise flashcard definitions/rules (non-scriptural & non-example-list)
  for (const fc of flashcards) {
    if (wbCount >= 2) break
    const body = cleanBullet(fc.back)
    if (containsSacredDelimiters(body) || /مثل:|كـ|من أمثلة/.test(body)) continue
    if (body.length < 38 || body.length > 220) continue
    const matchingKey = nodes
      .map((n) =>
        cleanBullet(n.title)
          .replace(/^.*:\s*/, '')
          .trim(),
      )
      .filter(
        (t) => t.split(' ').length <= 4 && t.length >= 4 && t.length <= 32 && body.includes(t),
      )
      .sort((a, b) => b.length - a.length)[0]
    if (!matchingKey) continue

    const template = body.replace(matchingKey, '{{blank}}')
    const distractors = distractorPool
      .filter((d) => d !== matchingKey && !template.includes(d))
      .slice(0, 3)
    if (distractors.length < 2) continue

    const bank = [matchingKey, ...distractors].sort((a, b) => a.localeCompare(b, 'ar'))
    const interactionData = {
      mode: 'word_bank' as const,
      blanksCount: 1,
      bank,
      template,
    }
    const answerSpec = { blanks: [matchingKey] }
    if (!isValidInteractivePair('word_bank', interactionData, answerSpec)) continue

    const nodeRefs = pickPrimaryNode(fc.node_ids ?? [], nodes)
    const id = nextId('WB')
    results.push({
      item: {
        id,
        unit_id: unit.id,
        kind: 'practice',
        prompt: `أكمل الفراغ بالعبارة العلمية الدقيقة (${fc.front.trim()}):`,
        skill: 'ضبط المصطلح',
        difficulty: 1,
        selection_mode: 'word_bank',
        interaction_data: interactionData,
        primary_node_id: nodeRefs.primary,
        secondary_node_ids: nodeRefs.secondary,
        counts_for_mastery: true,
        source: SOURCE_TAG,
        position: pos++,
        status: 'published',
        is_deleted: false,
      },
      choices: [],
      answerKey: {
        practice_id: id,
        correct_choice_ids: [],
        model_answer: null,
        answer_spec: answerSpec,
        self_check_criteria: [],
        explanation: `الصياغة الصحيحة: ${body}`,
      },
    })
    wbCount++
  }

  // Fallback True/False for units without distinction_tables using symmetric binary table categories
  if (distTrueFalseCount === 0) {
    const pair = binaryContrastPairs.at(0)
    if (pair) {
      const falseId = nextId('TF')
      results.push({
        item: {
          id: falseId,
          unit_id: unit.id,
          kind: 'practice',
          prompt: `صواب أم خطأ: يندرج «${pair.itemA}» ضمن خانة (${pair.catB}).`,
          skill: 'تمييز ونقد',
          difficulty: 2,
          selection_mode: 'true_false',
          interaction_data: null,
          primary_node_id: pair.nodeId,
          secondary_node_ids: [],
          counts_for_mastery: true,
          source: SOURCE_TAG,
          position: pos++,
          status: 'published',
          is_deleted: false,
        },
        choices: [
          { practice_id: falseId, choice_id: 'true', body: 'صواب', position: 0 },
          { practice_id: falseId, choice_id: 'false', body: 'خطأ', position: 1 },
        ],
        answerKey: {
          practice_id: falseId,
          correct_choice_ids: ['false'],
          model_answer: null,
          answer_spec: null,
          self_check_criteria: [],
          explanation: `خطأ؛ بل «${pair.itemA}» يندرج ضمن (${pair.catA})، أما (${pair.catB}) فمن أمثلتها: ${pair.itemB}.`,
        },
      })

      const trueId = nextId('TF')
      results.push({
        item: {
          id: trueId,
          unit_id: unit.id,
          kind: 'practice',
          prompt: `صواب أم خطأ: يندرج «${pair.itemB}» ضمن خانة (${pair.catB}).`,
          skill: 'تمييز ونقد',
          difficulty: 2,
          selection_mode: 'true_false',
          interaction_data: null,
          primary_node_id: pair.nodeId,
          secondary_node_ids: [],
          counts_for_mastery: true,
          source: SOURCE_TAG,
          position: pos++,
          status: 'published',
          is_deleted: false,
        },
        choices: [
          { practice_id: trueId, choice_id: 'true', body: 'صواب', position: 0 },
          { practice_id: trueId, choice_id: 'false', body: 'خطأ', position: 1 },
        ],
        answerKey: {
          practice_id: trueId,
          correct_choice_ids: ['true'],
          model_answer: null,
          answer_spec: null,
          self_check_criteria: [],
          explanation: `صحيح؛ فهذا العنصر مقرر ضمن (${pair.catB}) في وحدة «${unit.title_ar}».`,
        },
      })
    }
  }

  return results
}

async function main() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !secret) {
    throw new Error('SUPABASE_URL/VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required')
  }
  const db = createClient(url, secret, { auth: { persistSession: false } })

  const [unitsRes, nodesRes, tablesRes, distRes, memRes, cardsRes, existingPracticeRes] =
    await Promise.all([
      db.from('units').select('id,title_ar,position').eq('is_deleted', false).order('position'),
      db
        .from('knowledge_nodes')
        .select('id,unit_id,section_id,title,core_summary')
        .eq('is_deleted', false)
        .limit(1000),
      db
        .from('content_tables')
        .select('id,unit_id,section_id,title,table_type,header,rows,node_ids')
        .eq('is_deleted', false)
        .eq('status', 'published')
        .limit(1000),
      db
        .from('distinction_tables')
        .select('id,unit_id,section_id,title,columns,rows,golden_rule,node_ids')
        .eq('is_deleted', false)
        .eq('status', 'published')
        .limit(1000),
      db
        .from('memorization_summaries')
        .select('id,unit_id,section_id,title,body,hidden_phrases,node_ids')
        .eq('is_deleted', false)
        .eq('status', 'published')
        .limit(1000),
      db
        .from('flashcards')
        .select('id,unit_id,front,back,card_type,node_ids')
        .eq('is_deleted', false)
        .eq('status', 'published')
        .limit(2000),
      db.from('practice_items').select('id,unit_id,position').eq('is_deleted', false).limit(3000),
    ])

  for (const res of [
    unitsRes,
    nodesRes,
    tablesRes,
    distRes,
    memRes,
    cardsRes,
    existingPracticeRes,
  ]) {
    if (res.error) throw new Error(res.error.message)
  }

  const allUnits = (unitsRes.data ?? []) as UnitRow[]
  const units = UNIT_FILTER ? allUnits.filter((u) => u.id === UNIT_FILTER) : allUnits
  const allNodes = (nodesRes.data ?? []) as NodeRow[]
  const allTables = (tablesRes.data ?? []) as TableRow[]
  const allDistinctions = (distRes.data ?? []) as DistinctionRow[]
  const allMemorization = (memRes.data ?? []) as MemorizationRow[]
  const allFlashcards = (cardsRes.data ?? []) as FlashcardRow[]
  const existingRows = (existingPracticeRes.data ?? []) as {
    id: string
    unit_id: string
    position: number
  }[]
  const existingIds = new Set(existingRows.map((r) => r.id))

  const generated: GeneratedPractice[] = []
  for (const unit of units) {
    const maxPos = existingRows
      .filter((r) => r.unit_id === unit.id)
      .reduce((max, r) => Math.max(max, r.position), 0)

    const items = generateForUnit({
      unit,
      nodes: allNodes.filter((n) => n.unit_id === unit.id),
      tables: allTables.filter((t) => t.unit_id === unit.id),
      distinctions: allDistinctions.filter((d) => d.unit_id === unit.id),
      memorization: allMemorization.filter((m) => m.unit_id === unit.id),
      flashcards: allFlashcards.filter((f) => f.unit_id === unit.id),
      basePosition: maxPos + 100,
    })

    const countsByMode: Record<string, number> = {}
    for (const g of items) {
      countsByMode[g.item.selection_mode] = (countsByMode[g.item.selection_mode] ?? 0) + 1
    }
    console.log(`${unit.id} | total=${items.length} | ${JSON.stringify(countsByMode)}`)
    generated.push(...items)
  }

  console.log(`\nGenerated total: ${generated.length} verified interactive items.`)
  if (!APPLY) {
    console.log('\nSample items (first 4):')
    console.log(JSON.stringify(generated.slice(0, 4), null, 2))
    console.log('\nDry-run complete. Re-run with --apply to upsert non-existing IDs.')
    return
  }

  const { data: existingKeysData, error: existingKeysError } = await db
    .from('practice_answer_keys')
    .select('practice_id')
    .in(
      'practice_id',
      generated.map((g) => g.item.id),
    )
  if (existingKeysError) throw new Error(existingKeysError.message)
  const existingKeyIds = new Set((existingKeysData ?? []).map((k) => k.practice_id))

  const pendingItems = generated.filter((g) => !existingIds.has(g.item.id))
  const pendingChoices = generated
    .filter((g) => !existingKeyIds.has(g.item.id))
    .flatMap((g) => g.choices)
  const pendingKeys = generated
    .filter((g) => !existingKeyIds.has(g.item.id))
    .map((g) => g.answerKey)

  if (pendingItems.length === 0 && pendingKeys.length === 0) {
    console.log(
      'All generated interactive practice items and keys are already present in Supabase.',
    )
    return
  }

  const itemBatch = pendingItems.map((g) => g.item)

  for (let i = 0; i < itemBatch.length; i += 100) {
    const { error } = await db
      .from('practice_items')
      .upsert(itemBatch.slice(i, i + 100), { onConflict: 'id', ignoreDuplicates: true })
    if (error) throw new Error(`practice_items: ${error.message}`)
  }

  for (let i = 0; i < pendingChoices.length; i += 100) {
    const { error } = await db.from('practice_choices').upsert(pendingChoices.slice(i, i + 100), {
      onConflict: 'practice_id,choice_id',
      ignoreDuplicates: true,
    })
    if (error) throw new Error(`practice_choices: ${error.message}`)
  }

  for (let i = 0; i < pendingKeys.length; i += 100) {
    const { error } = await db
      .from('practice_answer_keys')
      .upsert(pendingKeys.slice(i, i + 100), { onConflict: 'practice_id', ignoreDuplicates: true })
    if (error) throw new Error(`practice_answer_keys: ${error.message}`)
  }

  console.log(
    `Applied ${itemBatch.length} new items and ${pendingKeys.length} answer keys to Supabase!`,
  )
}

await main()
