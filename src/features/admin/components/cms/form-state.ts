import { type CmsEntity, linesToStringMatrix, tableRowsToLines } from '#/features/admin/logic/cms'

export type CmsRow = Record<string, unknown>
export type FormState = Record<string, unknown>

export function field(values: FormState, key: string): unknown {
  return values[key]
}

export function text(values: FormState, key: string): string {
  const value = values[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.join(', ')
  return typeof value === 'number' ? String(value) : ''
}

export function num(values: FormState, key: string): number {
  const value = values[key]
  return typeof value === 'number' ? value : Number(value) || 0
}

export function blank(entity: CmsEntity, sectionId: string | null, position: number): FormState {
  switch (entity) {
    case 'section':
      return { title: '', intro: null, position, status: 'published' }
    case 'lesson_stage':
      return {
        sectionId,
        stageType: 'understand',
        title: 'بناء الفهم',
        goal: '',
        displayMode: 'guided_cards',
        position,
        isEnabled: true,
        status: 'draft',
      }
    case 'content_relation':
      return {
        sourceType: 'lesson_block',
        sourceId: '',
        relationType: 'explains',
        targetType: 'religious_text',
        targetId: '',
        note: null,
        position,
      }
    case 'mindmap':
      return {
        parentId: null,
        title: '',
        summaryContent: null,
        memorizationId: null,
        position,
        status: 'published',
      }
    case 'lesson_block':
      return {
        kind: 'narrative',
        sectionId,
        stageId: null,
        title: null,
        elementType: 'explanation',
        pedagogicalFocus: 'understand',
        metadata: {},
        originSource: 'editorial_cms',
        originRef: null,
        verbatimLocked: false,
        nodeIds: [],
        body: '',
        position,
        status: 'draft',
      }
    case 'memorization':
      return {
        title: null,
        body: '',
        sectionId,
        isOfficialConceptual: true,
        showInLesson: true,
        showInMemorize: true,
        hiddenPhrases: [],
        position,
        status: 'published',
      }
    case 'flashcard':
      return { front: '', back: '', cardType: null, position, status: 'published' }
    case 'practice':
      return {
        kind: 'practice',
        prompt: '',
        skill: null,
        difficulty: 2,
        position,
        status: 'draft',
        selectionMode: 'single',
        choices: [
          { id: 'a', body: '' },
          { id: 'b', body: '' },
          { id: 'c', body: '' },
          { id: 'd', body: '' },
        ],
        correctChoiceIds: ['a'],
        modelAnswer: '',
        interactionData: null,
        answerSpec: null,
        selfCheckCriteria: [],
        explanation: '',
        primaryNodeId: null,
        secondaryNodeIds: [],
        textId: null,
        countsForMastery: true,
        source: null,
      }
    case 'exam_question':
      return {
        kind: 'suggested',
        year: null,
        topic: null,
        passage: null,
        prompt: '',
        methodologyTip: null,
        textId: null,
        source: null,
        position,
        status: 'draft',
        subQuestions: [
          {
            uid: crypto.randomUUID(),
            label: '1',
            prompt: '',
            commandVerb: null,
            modelAnswer: '',
            criteria: [],
            position: 0,
          },
        ],
      }
    case 'religious_text':
      return {
        kind: 'quran',
        sourceKind: '',
        body: '',
        reference: null,
        surah: null,
        ayah: null,
        position,
        status: 'published',
      }
    case 'content_table':
      return {
        title: '',
        sectionId,
        tableType: 'structured_content',
        header: ['العمود 1', 'العمود 2'],
        rows: [''],
        isComparison: false,
        position,
        status: 'published',
      }
    case 'distinction_table':
      return {
        title: '',
        sectionId,
        columns: ['العنصر', 'الوصف'],
        rows: [''],
        goldenRule: null,
        position,
        status: 'published',
      }
    case 'rule':
    case 'benefit':
      return { title: '', body: '', position, status: 'published' }
  }
}

export function fromRow(
  entity: CmsEntity,
  row: CmsRow,
  choices: CmsRow[],
  key: CmsRow | undefined,
  subs: CmsRow[],
  answers: CmsRow[],
): FormState {
  switch (entity) {
    case 'section':
      return {
        title: row.title ?? '',
        intro: row.intro ?? null,
        position: row.position ?? 0,
        status: row.status ?? 'published',
      }
    case 'lesson_stage':
      return {
        sectionId: row.section_id ?? null,
        stageType: row.stage_type ?? 'understand',
        title: row.title ?? '',
        goal: row.goal ?? '',
        displayMode: row.display_mode ?? 'guided_cards',
        position: row.position ?? 0,
        isEnabled: row.is_enabled ?? true,
        status: row.status ?? 'draft',
      }
    case 'content_relation':
      return {
        sourceType: row.source_type ?? 'lesson_block',
        sourceId: row.source_id ?? '',
        relationType: row.relation_type ?? 'explains',
        targetType: row.target_type ?? 'religious_text',
        targetId: row.target_id ?? '',
        note: row.note ?? null,
        position: row.position ?? 0,
      }
    case 'mindmap':
      return {
        parentId: row.parent_id ?? null,
        title: row.title ?? '',
        summaryContent: row.summary_content ?? null,
        memorizationId: row.memorization_id ?? null,
        position: row.position ?? 0,
        status: row.status ?? 'published',
      }
    case 'lesson_block':
      return {
        kind: row.kind,
        sectionId: row.section_id ?? null,
        stageId: row.stage_id ?? null,
        title: row.title ?? null,
        elementType: row.element_type ?? 'explanation',
        pedagogicalFocus: row.pedagogical_focus ?? 'understand',
        metadata: (row.metadata as Record<string, unknown> | undefined) ?? {},
        originSource: row.origin_source ?? 'json_sot',
        originRef: row.origin_ref ?? null,
        verbatimLocked: Boolean(row.verbatim_locked),
        nodeIds: (row.node_ids as string[] | undefined) ?? [],
        body: row.body,
        position: row.position,
        status: row.status,
      }
    case 'memorization':
      return {
        title: row.title ?? null,
        body: row.body,
        sectionId: row.section_id ?? null,
        isOfficialConceptual: row.is_official_conceptual !== false,
        showInLesson: row.show_in_lesson !== false,
        showInMemorize: row.show_in_memorize !== false,
        hiddenPhrases: Array.isArray(row.hidden_phrases)
          ? row.hidden_phrases.map((phrase) => String(phrase ?? '')).filter(Boolean)
          : [],
        position: row.position,
        status: row.status,
      }
    case 'flashcard':
      return {
        front: row.front,
        back: row.back,
        cardType: row.card_type ?? null,
        position: row.position,
        status: row.status,
      }
    case 'practice':
      return {
        kind: row.kind,
        prompt: row.prompt,
        skill: row.skill ?? null,
        difficulty: row.difficulty ?? 2,
        position: row.position,
        status: row.status,
        selectionMode: row.selection_mode ?? 'single',
        choices: choices.map((choice) => ({ id: choice.choice_id, body: choice.body })),
        correctChoiceIds: key?.correct_choice_ids ?? [],
        modelAnswer: key?.model_answer ?? '',
        interactionData: row.interaction_data ?? null,
        answerSpec: key?.answer_spec ?? null,
        selfCheckCriteria: key?.self_check_criteria ?? [],
        explanation: key?.explanation ?? '',
        primaryNodeId: row.primary_node_id ?? null,
        secondaryNodeIds: row.secondary_node_ids ?? [],
        textId: row.text_id ?? null,
        countsForMastery: row.counts_for_mastery ?? true,
        source: row.source ?? null,
      }
    case 'exam_question':
      return {
        kind: row.kind,
        year: row.year ?? null,
        topic: row.topic ?? null,
        passage: row.passage ?? null,
        prompt: row.prompt,
        methodologyTip: row.methodology_tip ?? null,
        position: row.position,
        status: row.status,
        subQuestions: (subs.length ? subs : [{}]).map((sub, index) => {
          const answer = answers.find((item) => item.sub_question_id === sub.id)
          const subId = typeof sub.id === 'string' ? sub.id : null
          return {
            id: subId,
            uid: subId ?? crypto.randomUUID(),
            label: sub.label ?? String(index + 1),
            prompt: sub.prompt ?? '',
            commandVerb: sub.command_verb ?? null,
            nodeIds: sub.node_ids ?? [],
            modelAnswer: answer?.model_answer ?? '',
            criteria: answer?.self_check_criteria ?? [],
            position: sub.position ?? index,
          }
        }),
        textId: row.text_id ?? null,
        source: row.source ?? null,
      }
    case 'religious_text':
      return {
        kind: row.kind,
        body: row.body,
        reference: row.reference ?? null,
        surah: row.surah ?? null,
        ayah: row.ayah ?? null,
        sourceKind: row.source_kind ?? row.kind,
        position: row.position,
        status: row.status ?? 'published',
      }
    case 'content_table':
      return {
        title: row.title,
        sectionId: row.section_id ?? null,
        tableType: row.table_type ?? 'structured_content',
        header: row.header ?? [],
        rows: tableRowsToLines(row.rows),
        isComparison: row.is_comparison_matrix ?? false,
        position: row.position,
        status: row.status,
      }
    case 'distinction_table': {
      const columns = Array.isArray(row.columns) ? (row.columns as string[]) : []
      return {
        title: row.title,
        sectionId: row.section_id ?? null,
        columns,
        rows: tableRowsToLines(row.rows, columns.length),
        goldenRule: row.golden_rule ?? null,
        position: row.position,
        status: row.status,
      }
    }
    case 'rule':
    case 'benefit':
      return {
        title: row.title,
        body: row.body,
        position: row.position,
        status: row.status ?? 'published',
      }
  }
}

export function tableValues(values: FormState) {
  const lines = (field(values, 'rows') as string[]) ?? []
  const cleanCells = (items: unknown) =>
    Array.isArray(items) ? items.map((cell) => String(cell ?? '').trim()).filter(Boolean) : []
  return {
    ...values,
    header: cleanCells(field(values, 'header')),
    columns: cleanCells(field(values, 'columns')),
    rows: linesToStringMatrix(lines),
  }
}

export function listFor(payload: Record<string, unknown>, target: CmsEntity): CmsRow[] {
  switch (target) {
    case 'section':
      return (payload.sections ?? []) as CmsRow[]
    case 'lesson_stage':
      return (payload.lessonStages ?? []) as CmsRow[]
    case 'content_relation':
      return (payload.contentRelations ?? []) as CmsRow[]
    case 'mindmap':
      return (payload.mindmapNodes ?? []) as CmsRow[]
    case 'lesson_block':
      return (payload.blocks ?? []) as CmsRow[]
    case 'memorization':
      return (payload.memorization ?? []) as CmsRow[]
    case 'flashcard':
      return (payload.flashcards ?? []) as CmsRow[]
    case 'practice':
      return (payload.practice ?? []) as CmsRow[]
    case 'exam_question':
      return (payload.examQuestions ?? []) as CmsRow[]
    case 'religious_text':
      return (payload.texts ?? []) as CmsRow[]
    case 'content_table':
      return (payload.tables ?? []) as CmsRow[]
    case 'distinction_table':
      return (payload.distinctionTables ?? []) as CmsRow[]
    case 'rule':
      return (payload.rules ?? []) as CmsRow[]
    case 'benefit':
      return (payload.benefits ?? []) as CmsRow[]
  }
}

export function labelFor(target: CmsEntity, row: CmsRow): string {
  switch (target) {
    case 'section':
    case 'lesson_stage':
    case 'mindmap':
      return String(row.title ?? '').slice(0, 90)
    case 'content_relation':
      return `${String(row.source_id ?? '')} -> ${String(row.target_id ?? '')}`.slice(0, 90)
    case 'lesson_block':
      return String(row.title ?? row.body ?? '').slice(0, 90)
    case 'memorization':
      return String(row.body ?? '').slice(0, 90)
    case 'flashcard':
      return String(row.front ?? '').slice(0, 90)
    case 'practice':
      return String(row.prompt ?? '').slice(0, 90)
    case 'exam_question':
      return `${row.year ? `${row.year} — ` : ''}${String(row.prompt ?? '').slice(0, 80)}`
    case 'religious_text':
      return `${row.kind} — ${String(row.body ?? '').slice(0, 60)}`
    case 'content_table':
    case 'distinction_table':
    case 'rule':
    case 'benefit':
      return String(row.title ?? '').slice(0, 90)
  }
}
