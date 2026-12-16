import type {
  ContentTable,
  DistinctionTable,
  EnrichmentItem,
  LessonBlock,
  LessonSection,
  ReligiousText,
} from '#/features/learning/server/lesson.fns'

import { inferCleanTableTitle, isDocxCoverBannerBlock } from './legacy-adapter'

export type BookElementKind = 'intro' | 'section' | 'synthesis'

export type MemorizationItem = {
  id: string
  body: string
  emphasis: { text: string; role?: string }[]
}

export type BookElement = {
  id: string
  sectionId: string | null
  kind: BookElementKind
  title: string
  subtitle: string | null
  blocks: LessonBlock[]
  tables: ContentTable[]
  distinctionTables: DistinctionTable[]
  memorization: MemorizationItem[]
  rules: EnrichmentItem[]
  benefits: EnrichmentItem[]
  texts: ReligiousText[]
}

export type BuildBookElementsInput = {
  sections: LessonSection[]
  blocks: LessonBlock[]
  memorization: MemorizationItem[]
  tables: ContentTable[]
  distinctionTables: DistinctionTable[]
  texts: ReligiousText[]
  rules: EnrichmentItem[]
  benefits: EnrichmentItem[]
}

const SECTION_INTRO_DEDUP = 60

export function buildBookElements(input: BuildBookElementsInput): BookElement[] {
  const elements: BookElement[] = []
  const sectionIds = new Set(input.sections.map((section) => section.id))
  const cleanBlocks = input.blocks.filter(
    (block) => !isDocxCoverBannerBlock({ id: block.id, kind: block.kind, body: block.body }),
  )
  const cleanTables = input.tables.map((table) => ({
    ...table,
    title: inferCleanTableTitle(table.title, table.header),
  }))

  const introBlocks = cleanBlocks.filter(
    (block) =>
      block.kind === 'introduction' ||
      (block.kind === 'narrative' && (!block.sectionId || !sectionIds.has(block.sectionId))),
  )
  const methodologyBlocks = cleanBlocks.filter(
    (block) =>
      block.kind === 'methodology' && (!block.sectionId || !sectionIds.has(block.sectionId)),
  )

  const isMemorizationSummaryTable = (table: ContentTable) =>
    table.tableType === 'memorization_summary' || table.tableType === 'memory_summary'

  const unsectionedIntroTables = cleanTables.filter(
    (table) =>
      !isMemorizationSummaryTable(table) && (!table.sectionId || !sectionIds.has(table.sectionId)),
  )
  const unsectionedDistinctionTables = input.distinctionTables.filter(
    (table) => !table.sectionId || !sectionIds.has(table.sectionId),
  )

  if (introBlocks.length > 0 || unsectionedIntroTables.length > 0) {
    elements.push({
      id: 'book-intro',
      sectionId: null,
      kind: 'intro',
      title: 'المدخل التصوري والنظرة الشاملة للوحدة',
      subtitle: 'تمهيد لفهم محور الدرس وخريطة عناصره قبل الدخول في التفاصيل.',
      blocks: introBlocks,
      tables: unsectionedIntroTables,
      distinctionTables: [],
      memorization: [],
      rules: [],
      benefits: [],
      texts: [],
    })
  }

  for (const section of input.sections) {
    const sectionBlocks = cleanBlocks.filter(
      (block) =>
        (block.kind === 'narrative' || block.kind === 'methodology') &&
        block.sectionId === section.id,
    )
    const sectionTables = cleanTables.filter(
      (table) => table.sectionId === section.id && !isMemorizationSummaryTable(table),
    )
    const sectionDistinctions = input.distinctionTables.filter(
      (table) => table.sectionId === section.id,
    )

    // Avoid showing section.intro if its text duplicates the start of the first block.
    const trimmedIntro = section.intro?.trim() ?? ''
    const firstBlockBody = sectionBlocks[0]?.body.trim() ?? ''
    const introPrefix = trimmedIntro.slice(0, Math.min(trimmedIntro.length, SECTION_INTRO_DEDUP))
    const subtitle = trimmedIntro && !firstBlockBody.startsWith(introPrefix) ? trimmedIntro : null

    elements.push({
      id: section.id,
      sectionId: section.id,
      kind: 'section',
      title: section.title,
      subtitle,
      blocks: sectionBlocks,
      tables: sectionTables,
      distinctionTables: sectionDistinctions,
      memorization: [],
      rules: [],
      benefits: [],
      texts: [],
    })
  }

  const lastSection = [...elements].reverse().find((element) => element.kind === 'section')
  if (lastSection) {
    lastSection.blocks.push(...methodologyBlocks)
    lastSection.distinctionTables.push(...unsectionedDistinctionTables)
    lastSection.rules.push(...input.rules)
    lastSection.benefits.push(...input.benefits)
    lastSection.texts.push(...input.texts)
  }

  const hasSynthesis =
    !lastSection &&
    (methodologyBlocks.length > 0 ||
      unsectionedDistinctionTables.length > 0 ||
      input.rules.length > 0 ||
      input.benefits.length > 0 ||
      input.texts.length > 0)

  if (hasSynthesis) {
    elements.push({
      id: 'book-synthesis',
      sectionId: null,
      kind: 'synthesis',
      title: 'القواعد المنهجية والشواهد',
      subtitle: 'قواعد الإجابة والشواهد والتطبيقات المساندة للدرس.',
      blocks: methodologyBlocks,
      tables: [],
      distinctionTables: unsectionedDistinctionTables,
      memorization: [],
      rules: input.rules,
      benefits: input.benefits,
      texts: input.texts,
    })
  }

  return elements
}

export function pickInitialElementIndex(
  elements: BookElement[],
  completedSectionIds: string[],
  readingCompletedAt: string | null,
  lastItemId: string | null,
): number {
  if (elements.length === 0) return 0
  if (lastItemId) {
    const matched = elements.findIndex(
      (element) => element.id === lastItemId || element.sectionId === lastItemId,
    )
    if (matched >= 0) return matched
  }
  if (!readingCompletedAt) {
    const firstPending = elements.findIndex(
      (element) => element.sectionId && !completedSectionIds.includes(element.sectionId),
    )
    if (firstPending >= 0) return firstPending
  }
  return 0
}
