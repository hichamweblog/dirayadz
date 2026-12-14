/**
 * Diraya content importer.
 *
 * Reads `source_of_truth/` and upserts the curriculum into Supabase.
 * - Dry-run by default: `bun scripts/import-sot.ts`
 * - Apply:            `bun scripts/import-sot.ts --apply`
 * - Single unit:      `bun scripts/import-sot.ts --apply --unit=U01`
 *
 * Guarantees:
 * - Every imported row is unpublished (`status = 'draft'`) pending scientific review.
 * - Idempotent: deterministic ids + `ignoreDuplicates`, so re-running never overwrites CMS edits.
 * - Never mutates existing rows; the database stays the single source of truth after the first run.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

type Json = Record<string, unknown>

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_DIR = join(ROOT, 'source_of_truth')

const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const UNIT_FILTER = process.argv.find((arg) => arg.startsWith('--unit='))?.split('=')[1]

const RELIGIOUS_TEXT_KIND_MAP: Record<string, string> = {
  quran: 'quran',
  ayah: 'quran',
  hadith: 'hadith',
  athar: 'athar',
  athr: 'athar',
  figh_text: 'figh_text',
  legal_text: 'figh_text',
  legal_statute: 'figh_text',
  fiqh_definition: 'figh_text',
  fiqh_rule: 'figh_text',
  fatwa_or_standard: 'figh_text',
  scholar_statement: 'figh_text',
  scholarly_consensus: 'figh_text',
  intellectual_claim: 'figh_text',
  historical_document: 'historical_document',
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function firstText(...values: unknown[]): string {
  return (
    values.find((value): value is string => typeof value === 'string' && value.trim().length > 0) ??
    ''
  )
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function strings(value: unknown): string[] {
  return toArray(value).filter((item): item is string => typeof item === 'string')
}

function slugFor(unitId: string): string {
  const number = Number.parseInt(unitId.replace(/\D/g, ''), 10)
  return `unit-${String(number).padStart(2, '0')}`
}

type Rows = Record<string, Json[]>

function emptyRows(): Rows {
  return {
    units: [],
    unit_sections: [],
    official_elements: [],
    knowledge_nodes: [],
    lesson_blocks: [],
    memorization_summaries: [],
    content_tables: [],
    distinction_tables: [],
    religious_texts: [],
    unit_rules: [],
    unit_benefits: [],
    flashcards: [],
    practice_items: [],
    practice_choices: [],
    practice_answer_keys: [],
    exam_questions: [],
    exam_sub_questions: [],
    exam_model_answers: [],
    mindmaps: [],
    mindmap_nodes: [],
  }
}

function collectUnit(entry: Json, rows: Rows, stats: Record<string, number>): void {
  const unitId = text(entry.unit_id)
  const file = text(entry.file)
  if (!unitId || !file) return

  const doc = JSON.parse(readFileSync(join(SOURCE_DIR, 'units', file), 'utf8')) as Json
  const meta = (doc.meta ?? {}) as Json
  const lesson = (doc.lesson ?? {}) as Json
  const assessment = (doc.assessment ?? {}) as Json
  const enrichment = (doc.enrichment ?? {}) as Json

  const appNumber = Number(
    entry.folder_unit_number ?? Number.parseInt(unitId.replace(/\D/g, ''), 10),
  )

  rows.units.push({
    id: unitId,
    slug: slugFor(unitId),
    app_number: appNumber,
    title_ar: text(meta.title, text(entry.title)),
    subtitle_ar: null,
    learning_objective: nullableText(meta.learning_objective),
    official_unit_numbers: toArray(meta.official_unit_numbers).filter(
      (item) => typeof item === 'number',
    ),
    is_free: appNumber <= 2,
    status: 'draft',
    position: appNumber,
  })
  stats.units += 1

  const sections = toArray(lesson.sections).map((section, index) => {
    const value = section as Json
    return {
      id: text(value.id, `${unitId}-SEC-${String(index + 1).padStart(2, '0')}`),
      unit_id: unitId,
      title: text(value.title, `القسم ${index + 1}`),
      intro: nullableText(value.intro),
      position: index,
    }
  })
  rows.unit_sections.push(...sections)
  const rawSections = toArray(lesson.sections).map((section) => section as Json)
  const sectionByNode = new Map<string, string>()
  for (const [index, section] of rawSections.entries()) {
    const sectionId = sections[index]?.id
    if (!sectionId) continue
    for (const nodeId of strings(section.node_ids)) sectionByNode.set(nodeId, sectionId)
  }
  const resolveSection = (value: Json): string | null => {
    const matches = new Set(
      strings(value.related_node_ids).flatMap((id) => {
        const sectionId = sectionByNode.get(id)
        return sectionId ? [sectionId] : []
      }),
    )
    return matches.size === 1 ? ([...matches][0] ?? null) : null
  }

  const conceptual = toArray((doc.official as Json | undefined)?.conceptual_elements)
  conceptual.forEach((element, index) => {
    const value = element as Json
    if (!text(value.id)) return
    rows.official_elements.push({
      id: text(value.id),
      unit_id: unitId,
      title: text(value.title, `العنصر ${index + 1}`),
      verification: (value.verification ?? {}) as Json,
      position: index,
    })
  })
  stats.official_elements += conceptual.length

  const nodes = toArray(doc.nodes)
  nodes.forEach((node, index) => {
    const value = node as Json
    if (!text(value.id)) return
    rows.knowledge_nodes.push({
      id: text(value.id),
      unit_id: unitId,
      section_id: nullableText(value.section_id) ?? sectionByNode.get(text(value.id)) ?? null,
      title: text(value.title, `العقدة ${index + 1}`),
      classification: nullableText(value.classification),
      core_summary: nullableText(value.core_summary),
      explanation: nullableText(value.explanation),
      didactic_example: nullableText(value.didactic_example),
      keywords: strings(value.keywords),
      approval_status: nullableText(value.approval_status),
      official_element_refs: strings(value.official_element_refs),
      position: index,
    })
  })
  stats.knowledge_nodes += nodes.length

  const sectionBoundaryRe =
    /^(?:القسم الثالث:\s*(?:الحصر|أسئلة|بنك)|القسم الرابع:|أولاً:\s*أسئلة امتحانات البكالوريا|الحصر الشامل لأسئلة|نصائح تطبيقية لمنصة)/
  const normalizeArabic = (input: string) =>
    input
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()

  const rawNarrativeBlocks = toArray((lesson.narrative as Json | undefined)?.blocks)
  const s3Idx = rawNarrativeBlocks.findIndex((b) =>
    sectionBoundaryRe.test(text((b as Json).text).trim()),
  )
  const cleanNarrativeBlocks = s3Idx >= 0 ? rawNarrativeBlocks.slice(0, s3Idx) : rawNarrativeBlocks

  let currentSecIdx = -1
  cleanNarrativeBlocks.forEach((block, index) => {
    const value = block as Json
    const body = text(value.text)
    if (!body.trim()) return
    const firstLine = body.trim().split('\n')[0]?.trim() ?? ''
    for (let j = Math.max(0, currentSecIdx); j < sections.length; j += 1) {
      const candidate = sections[j]
      if (!candidate) continue
      const normLine = normalizeArabic(firstLine)
      const normTitle = normalizeArabic(candidate.title)
      if (normTitle && (normLine === normTitle || normLine.startsWith(normTitle))) {
        currentSecIdx = j
        break
      }
      if (candidate.intro) {
        const normIntro = normalizeArabic(candidate.intro).slice(0, 35)
        if (normIntro.length >= 16 && normalizeArabic(body).startsWith(normIntro)) {
          currentSecIdx = j
          break
        }
      }
    }
    const viaNode = resolveSection(value)
    const sectionId = currentSecIdx >= 0 ? (sections[currentSecIdx]?.id ?? viaNode) : viaNode

    rows.lesson_blocks.push({
      id: text(value.id, `${unitId}-BLK-${String(index + 1).padStart(3, '0')}`),
      unit_id: unitId,
      section_id: sectionId,
      kind: 'narrative',
      body,
      emphasis: toArray(value.emphasis),
      node_ids: strings(value.related_node_ids),
      position: index,
      status: 'draft',
    })
  })
  stats.lesson_blocks = (stats.lesson_blocks ?? 0) + cleanNarrativeBlocks.length

  if (text(lesson.introduction).trim()) {
    rows.lesson_blocks.push({
      id: `${unitId}-INTRO`,
      unit_id: unitId,
      section_id: null,
      kind: 'introduction',
      body: text(lesson.introduction),
      emphasis: [],
      node_ids: [],
      position: 0,
      status: 'draft',
    })
  }
  if (text(lesson.methodological_introduction).trim()) {
    rows.lesson_blocks.push({
      id: `${unitId}-METHOD`,
      unit_id: unitId,
      section_id: null,
      kind: 'methodology',
      body: text(lesson.methodological_introduction),
      emphasis: [],
      node_ids: [],
      position: 1,
      status: 'draft',
    })
  }

  toArray(lesson.memorization && (lesson.memorization as Json).blocks).forEach((block, index) => {
    const value = block as Json
    const body = text(value.text)
    if (!body.trim()) return
    rows.memorization_summaries.push({
      id: text(value.id, `${unitId}-MEM-${String(index + 1).padStart(3, '0')}`),
      unit_id: unitId,
      section_id: resolveSection(value),
      body,
      emphasis: toArray(value.emphasis),
      node_ids: strings(value.related_node_ids),
      position: index,
      status: 'draft',
    })
  })
  stats.memorization_summaries =
    (stats.memorization_summaries ?? 0) +
    toArray(lesson.memorization && (lesson.memorization as Json).blocks).length

  toArray(lesson.tables).forEach((table, index) => {
    const value = table as Json
    const sectionLabel = text(value.section)
    const rawType = text(value.table_type, 'structured_content')
    const tableType =
      sectionLabel.includes('القسم الثاني') || rawType === 'memory_summary'
        ? 'memorization_summary'
        : rawType
    rows.content_tables.push({
      id: text(value.id, `${unitId}-TBL-${String(index + 1).padStart(2, '0')}`),
      unit_id: unitId,
      section_id: tableType === 'memorization_summary' ? null : resolveSection(value),
      title: text(value.title, text(value.section, `جدول ${index + 1}`)),
      table_type: tableType,
      is_comparison_matrix:
        value.is_comparison_matrix === true || text(value.table_type).includes('comparison'),
      header: toArray(value.header),
      rows: toArray(value.rows),
      position: index,
      status: 'draft',
    })
  })
  stats.content_tables += toArray(lesson.tables).length

  toArray(lesson.distinction_tables).forEach((table, index) => {
    const value = table as Json
    rows.distinction_tables.push({
      id: text(value.id, `${unitId}-DT-${String(index + 1).padStart(2, '0')}`),
      unit_id: unitId,
      section_id: resolveSection({ related_node_ids: value.node_ids }),
      title: text(value.title, `جدول تمييز ${index + 1}`),
      columns: toArray(value.columns),
      rows: toArray(value.rows),
      golden_rule: nullableText(value.golden_rule),
      node_ids: strings(value.node_ids),
      position: index,
      status: 'draft',
    })
  })
  stats.distinction_tables += toArray(lesson.distinction_tables).length

  toArray(doc.texts).forEach((item) => {
    const value = item as Json
    const sourceKind = text(value.kind)
    const pool = text(value.pool)
    if (pool === 'holdout' || sourceKind.startsWith('holdout_')) return
    const kind = RELIGIOUS_TEXT_KIND_MAP[sourceKind]
    if (!text(value.id) || !text(value.body) || !kind) return
    rows.religious_texts.push({
      id: text(value.id),
      unit_id: unitId,
      kind,
      body: text(value.body),
      reference: nullableText(value.reference),
      surah: nullableText(value.surah),
      ayah: nullableText(value.ayah),
      source_kind: sourceKind,
      usage: strings(value.usage),
      position: rows.religious_texts.length,
    })
  })

  for (const [listKey, table] of [
    ['methodological_rules', 'unit_rules'],
    ['benefits', 'unit_benefits'],
  ] as const) {
    toArray(enrichment[listKey]).forEach((item, index) => {
      const value = item as Json
      const body = text(value.content, text(value.body))
      if (!text(value.id) || !body.trim()) return
      rows[table].push({
        id: text(value.id),
        unit_id: unitId,
        title: text(value.title, `عنصر ${index + 1}`),
        body,
        keywords: strings(value.keywords),
        position: index,
      })
    })
  }

  toArray(doc.flashcards).forEach((item, index) => {
    const value = item as Json
    const front = text(value.front, text(value.question))
    const back = text(value.back, text(value.answer))
    if (!front.trim() || !back.trim()) return
    rows.flashcards.push({
      id: text(value.id, `${unitId}-FC-${String(index + 1).padStart(3, '0')}`),
      unit_id: unitId,
      front,
      back,
      card_type: nullableText(value.card_type),
      sibling_group: nullableText(value.sibling_group),
      node_ids: strings(value.node_ids),
      position: index,
      status: 'draft',
    })
  })
  stats.flashcards += toArray(doc.flashcards).length

  const addPracticeItem = (input: {
    value: Json
    id: string
    kind: 'practice' | 'comprehension' | 'drill'
    index: number
    selectionMode: 'single' | 'multiple' | 'open'
    options?: Json[]
    modelAnswer?: string
    criteria?: string[]
    explanation?: string
    forceDraft?: boolean
  }) => {
    const {
      value,
      id,
      kind,
      index,
      selectionMode,
      options = [],
      modelAnswer = '',
      criteria = [],
      explanation = '',
      forceDraft = false,
    } = input
    const prompt = text(value.prompt, text(value.question))
    if (!id || !prompt.trim()) return false

    rows.practice_items.push({
      id,
      unit_id: unitId,
      kind,
      skill: nullableText(value.skill) ?? nullableText(value.category),
      prompt,
      primary_node_id: nullableText(value.primary_node),
      secondary_node_ids: strings(value.secondary_nodes),
      text_id: nullableText(value.text_id),
      difficulty:
        typeof value.difficulty === 'number' ? Math.min(5, Math.max(1, value.difficulty)) : 2,
      counts_for_mastery: value.counts_for_mastery !== false,
      selection_mode: selectionMode,
      source: nullableText(value.source),
      position: index,
      status: 'draft',
    })

    const choiceRows = options.map((option, optionIndex) => ({
      practice_id: id,
      choice_id: text(option.id, String.fromCharCode(97 + optionIndex)),
      body: text(option.text, text(option.body)),
      position: optionIndex,
    }))
    rows.practice_choices.push(...choiceRows)

    const correctChoiceIds = [
      ...new Set(
        options.flatMap((option, optionIndex) =>
          option.correct === true ? [text(option.id, String.fromCharCode(97 + optionIndex))] : [],
        ),
      ),
    ].filter((choiceId) => choiceRows.some((choice) => choice.choice_id === choiceId))
    const distractorRationales: Record<string, string> = {}
    for (const [optionIndex, option] of options.entries()) {
      const choiceId = text(option.id, String.fromCharCode(97 + optionIndex))
      const rationale = nullableText(option.distractor_rationale)
      if (rationale) distractorRationales[choiceId] = rationale
    }

    const hasObjectiveKey = selectionMode !== 'open' && correctChoiceIds.length > 0
    const hasOpenKey = selectionMode === 'open' && modelAnswer.trim().length > 0
    if ((hasObjectiveKey || hasOpenKey) && !forceDraft) {
      rows.practice_answer_keys.push({
        practice_id: id,
        correct_choice_ids: correctChoiceIds,
        model_answer: modelAnswer.trim() || null,
        self_check_criteria: criteria,
        explanation,
        distractor_rationales: distractorRationales,
      })
    }
    return true
  }

  toArray(assessment.practice).forEach((item, index) => {
    const value = item as Json
    if (value.is_deleted === true) return
    const options = toArray(value.options).map((option) => option as Json)
    const correctOptions = options.filter((option) => option.correct === true)
    const sourceMode = text(value.selection_mode)
    const isOpen = text(value.type) === 'open_question' || options.length < 2
    const selectionMode: 'single' | 'multiple' | 'open' = isOpen
      ? 'open'
      : sourceMode === 'multi' ||
          sourceMode === 'multiple' ||
          sourceMode === 'multiple_select' ||
          correctOptions.length > 1
        ? 'multiple'
        : 'single'
    const modelAnswer = firstText(
      value.model_answer,
      value.answer,
      value.teaching_rationale,
      value.explanation,
    )
    const explanation = firstText(
      value.explanation,
      value.teaching_rationale,
      value.methodological_justification,
    )
    addPracticeItem({
      value,
      id: text(value.id),
      kind: 'practice',
      index,
      selectionMode,
      options: selectionMode === 'open' ? [] : options,
      modelAnswer,
      criteria: strings(value.self_check_criteria),
      explanation: explanation === modelAnswer ? '' : explanation,
    })
  })

  toArray(assessment.comprehension).forEach((item, index) => {
    const value = item as Json
    const modelAnswer = firstText(value.model_answer, value.answer)
    if (!modelAnswer.trim() || text(value.type) === 'template') return
    addPracticeItem({
      value,
      id: text(value.id),
      kind: 'comprehension',
      index,
      selectionMode: 'open',
      modelAnswer,
      criteria: strings(value.self_check_criteria),
      explanation: text(value.methodological_tip),
    })
  })

  toArray(assessment.drills).forEach((item, index) => {
    const value = item as Json
    const modelAnswer = firstText(value.model_answer, value.answer)
    if (!modelAnswer.trim() || text(value.type) === 'template') return
    addPracticeItem({
      value,
      id: text(value.id),
      kind: 'drill',
      index,
      selectionMode: 'open',
      modelAnswer,
      criteria: strings(value.self_check_criteria),
      explanation: text(value.methodological_tip),
    })
  })
  stats.practice_items += toArray(assessment.practice).length
  stats.practice_items += toArray(assessment.comprehension).length
  stats.practice_items += toArray(assessment.drills).length

  toArray(assessment.bac).forEach((item, index) => {
    const value = item as Json
    const prompt = text(value.prompt, text(value.question))
    if (!text(value.id) || !prompt.trim()) return
    rows.exam_questions.push({
      id: text(value.id),
      unit_id: unitId,
      kind: 'bac',
      year: typeof value.year === 'number' ? value.year : null,
      topic: nullableText(value.topic) ?? nullableText(value.topic_no),
      passage: nullableText(value.passage) ?? nullableText(value.evidence_snippet),
      prompt,
      methodology_tip: nullableText(value.methodology_tip),
      text_id: nullableText(value.text_id),
      source: nullableText(value.source),
      position: index,
      status: 'draft',
    })
    const legacyAnswer = text(
      value.full_answer,
      text(value.answer, text(value.official_answer_summary)),
    )
    if (!toArray(value.sub_questions).length && legacyAnswer.trim()) {
      const subId = `${text(value.id)}-1`
      rows.exam_sub_questions.push({
        id: subId,
        question_id: text(value.id),
        label: null,
        command_verb: null,
        prompt,
        node_ids: [],
        position: 0,
      })
      rows.exam_model_answers.push({
        sub_question_id: subId,
        model_answer: legacyAnswer,
        self_check_criteria: [],
      })
    }
    toArray(value.sub_questions).forEach((sub, subIndex) => {
      const subValue = sub as Json
      const subId = text(subValue.id, `${text(value.id)}-${subIndex + 1}`)
      rows.exam_sub_questions.push({
        id: subId,
        question_id: text(value.id),
        label: nullableText(subValue.label),
        command_verb: nullableText(subValue.command_verb),
        prompt: text(subValue.prompt),
        node_ids: strings(subValue.node_ids),
        position: subIndex,
      })
      if (text(subValue.model_answer).trim()) {
        rows.exam_model_answers.push({
          sub_question_id: subId,
          model_answer: text(subValue.model_answer),
          self_check_criteria: strings(subValue.self_check_criteria ?? subValue.criteria),
        })
      }
    })
  })
  stats.exam_questions += toArray(assessment.bac).length

  toArray(assessment.qa_bank).forEach((item, index) => {
    const value = item as Json
    const question = firstText(value.questions, value.question, value.title)
    const questionId = text(value.id, `${unitId}-QA-${String(index + 1).padStart(2, '0')}`)
    const answer = text(value.answer)
    if (!questionId || !question.trim()) return
    if (answer.trim().startsWith('الإجابة النموذجية في جدول منهجي:')) return
    if (question.trim().includes('|') && question.trim().includes('\n')) return

    const rawEvidence = nullableText(value.evidence)
    const rawTitle = nullableText(value.title)
    const isMetaEvidence =
      rawEvidence === 'proposed_qa_bank' ||
      rawEvidence === 'bac_exam_bank' ||
      rawEvidence === 'qa_bank_table'
    const titleLooksLikeSanad =
      rawTitle !== null &&
      (rawTitle.length > 75 ||
        /[﴿«]/.test(rawTitle) ||
        /^(السند|السياق|جاء في|روى|عن\s|قال تعالى|قال رسول|نص المسألة)/.test(rawTitle))

    const passage =
      !isMetaEvidence && rawEvidence ? rawEvidence : titleLooksLikeSanad ? rawTitle : null
    const topic = titleLooksLikeSanad ? 'تحليل سند شرعي' : (rawTitle ?? nullableText(value.label))

    rows.exam_questions.push({
      id: questionId,
      unit_id: unitId,
      kind: 'extraction',
      year: null,
      topic,
      passage,
      prompt: question,
      methodology_tip: nullableText(value.methodology_tip),
      text_id: nullableText(value.text_id),
      source: nullableText(value.source),
      position: 100 + index,
      status: 'draft',
    })
    const subId = `${questionId}-S01`
    rows.exam_sub_questions.push({
      id: subId,
      question_id: questionId,
      label: nullableText(value.label),
      command_verb: null,
      prompt: question,
      node_ids: strings(value.node_ids),
      position: 0,
    })
    if (answer.trim()) {
      rows.exam_model_answers.push({
        sub_question_id: subId,
        model_answer: answer,
        self_check_criteria: [],
      })
    }
  })
  stats.qa_bank += toArray(assessment.qa_bank).length

  const mindmap = (doc.mindmap ?? {}) as Json
  if (text(mindmap.title)) {
    const mapId = `${unitId}-MINDMAP`
    rows.mindmaps.push({
      id: mapId,
      unit_id: unitId,
      title: text(mindmap.title),
      map_type: nullableText(mindmap.type),
      root_title: text(mindmap.root_node, text(mindmap.title)),
      official_alignment: nullableText(mindmap.official_alignment),
    })
    let counter = 0
    const walk = (node: Json, parentId: string | null) => {
      counter += 1
      const nodeId = `${mapId}-N${String(counter).padStart(3, '0')}`
      rows.mindmap_nodes.push({
        id: nodeId,
        mindmap_id: mapId,
        parent_id: parentId,
        title: text(node.title, text(node.node)),
        node_ids: strings(node.node_ids),
        position: counter,
      })
      for (const child of toArray(node.children)) walk(child as Json, nodeId)
    }
    const structure = (mindmap.structure ?? {}) as Json
    for (const branch of Object.values(structure)) {
      if (branch && typeof branch === 'object') walk(branch as Json, null)
    }
    stats.mindmap_nodes += counter
  }
}

function loadRows(): Rows {
  const index = JSON.parse(readFileSync(join(SOURCE_DIR, 'index.json'), 'utf8')) as Json
  const rows = emptyRows()
  const stats: Record<string, number> = {}
  const entries = toArray(index.units).filter((entry) => {
    if (!UNIT_FILTER) return true
    return text((entry as Json).unit_id) === UNIT_FILTER
  })

  for (const entry of entries) collectUnit(entry as Json, rows, stats)

  const files = new Set(toArray(index.units).map((entry) => text((entry as Json).file)))
  const orphans = readdirSync(join(SOURCE_DIR, 'units')).filter(
    (file) => file.endsWith('.json') && !files.has(file),
  )

  console.log('Diraya importer')
  console.log(
    `  units in manifest: ${toArray(index.units).length}${UNIT_FILTER ? ` (filter: ${UNIT_FILTER})` : ''}`,
  )
  console.log(`  orphan files:      ${orphans.length ? orphans.join(', ') : 'none'}`)
  for (const [table, list] of Object.entries(rows)) {
    console.log(`  ${table.padEnd(24)} ${list.length}`)
  }
  return rows
}

async function applyRows(rows: Rows): Promise<void> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !secret) {
    throw new Error(
      'SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SECRET_KEY are required with --apply',
    )
  }

  const supabase = createClient(url, secret, { auth: { persistSession: false } })

  const order: (keyof Rows)[] = [
    'units',
    'unit_sections',
    'official_elements',
    'knowledge_nodes',
    'lesson_blocks',
    'memorization_summaries',
    'content_tables',
    'distinction_tables',
    'religious_texts',
    'unit_rules',
    'unit_benefits',
    'flashcards',
    'practice_items',
    'practice_choices',
    'practice_answer_keys',
    'exam_questions',
    'exam_sub_questions',
    'exam_model_answers',
    'mindmaps',
    'mindmap_nodes',
  ]

  const summary: Record<string, { inserted: number; skipped: number }> = {}

  for (const table of order) {
    const list = rows[table]
    if (!list.length) {
      summary[table] = { inserted: 0, skipped: 0 }
      continue
    }

    const keyColumns =
      table === 'practice_choices'
        ? ['practice_id', 'choice_id']
        : table === 'practice_answer_keys'
          ? ['practice_id']
          : table === 'exam_model_answers'
            ? ['sub_question_id']
            : ['id']
    const lookupColumn = keyColumns[0] ?? 'id'
    const conflictTarget = keyColumns.join(',')
    const makeKey = (row: Json): string | null => {
      const values = keyColumns.map((column) => String(row[column] ?? ''))
      return values.every(Boolean) ? JSON.stringify(values) : null
    }
    const ids = [...new Set(list.map((row) => String(row[lookupColumn] ?? '')))].filter(Boolean)
    const existing = new Set<string>()
    const lookupBatchSize = table === 'practice_choices' ? 100 : 200

    for (let index = 0; index < ids.length; index += lookupBatchSize) {
      const batch = ids.slice(index, index + lookupBatchSize)
      const { data, error } = await supabase
        .from(table)
        .select(keyColumns.join(', '))
        .in(lookupColumn, batch)
      if (error) throw new Error(`${table}: ${error.message}`)
      for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
        const key = makeKey(row)
        if (key) existing.add(key)
      }
    }

    const seen = new Set(existing)
    const pending: Json[] = []
    for (const row of list) {
      const key = makeKey(row)
      if (!key || seen.has(key)) continue
      seen.add(key)
      pending.push(row)
    }

    if (!pending.length) {
      summary[table] = { inserted: 0, skipped: list.length }
      console.log(`  ${table}: up to date (${list.length} skipped)`)
      continue
    }

    for (let index = 0; index < pending.length; index += 100) {
      const batch = pending.slice(index, index + 100)
      const { error } = await supabase.from(table).upsert(batch, {
        onConflict: conflictTarget,
        ignoreDuplicates: true,
      })
      if (error) throw new Error(`${table}: ${error.message}`)
    }

    summary[table] = { inserted: pending.length, skipped: list.length - pending.length }
    console.log(`  ${table}: inserted ${pending.length}, skipped ${list.length - pending.length}`)
  }

  const { error: runError } = await supabase.from('import_runs').insert({
    manifest: { source: 'source_of_truth', unitFilter: UNIT_FILTER ?? null },
    status: 'completed',
    stats: summary,
    finished_at: new Date().toISOString(),
  })
  if (runError) console.warn(`import_runs: ${runError.message}`)
}

const rows = loadRows()
if (APPLY) {
  await applyRows(rows)
  console.log('Import applied. All new content is draft pending scientific review.')
} else {
  console.log('Dry run only. Re-run with --apply to write to Supabase.')
}
