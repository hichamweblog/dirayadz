import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert, Badge, Button, Card, Field, inputClass } from '#/components/ui/primitives'
import {
  deleteContentFn,
  restoreRevisionFn,
  saveContentFn,
} from '#/features/admin/server/content.fns'
import { updateUnitMetaFn } from '#/features/admin/server/settings.fns'

type Entity =
  | 'lesson_block'
  | 'memorization'
  | 'flashcard'
  | 'practice'
  | 'exam_question'
  | 'religious_text'
  | 'content_table'
  | 'distinction_table'
  | 'rule'
  | 'benefit'

type Row = Record<string, unknown>

const ENTITY_LABELS: { entity: Entity; label: string }[] = [
  { entity: 'lesson_block', label: 'الدرس' },
  { entity: 'memorization', label: 'الحفظ' },
  { entity: 'flashcard', label: 'البطاقات' },
  { entity: 'practice', label: 'التدريب' },
  { entity: 'exam_question', label: 'الامتحان' },
  { entity: 'religious_text', label: 'النصوص' },
  { entity: 'content_table', label: 'الجداول' },
  { entity: 'distinction_table', label: 'جداول التمييز' },
  { entity: 'rule', label: 'القواعد' },
  { entity: 'benefit', label: 'الفوائد' },
]

const TABLE_BY_ENTITY: Record<Entity, string> = {
  lesson_block: 'lesson_blocks',
  memorization: 'memorization_summaries',
  flashcard: 'flashcards',
  practice: 'practice_items',
  exam_question: 'exam_questions',
  religious_text: 'religious_texts',
  content_table: 'content_tables',
  distinction_table: 'distinction_tables',
  rule: 'unit_rules',
  benefit: 'unit_benefits',
}

type FormState = Record<string, unknown>

function blank(entity: Entity, sectionId: string | null, position: number): FormState {
  switch (entity) {
    case 'lesson_block':
      return { kind: 'narrative', sectionId, body: '', position, status: 'published' }
    case 'memorization':
      return { body: '', sectionId, position, status: 'published' }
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
        kind: 'bac',
        year: null,
        topic: null,
        passage: null,
        prompt: '',
        methodologyTip: null,
        position,
        status: 'published',
        subQuestions: [
          { label: '1', prompt: '', commandVerb: null, modelAnswer: '', criteria: [], position: 0 },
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
      }
    case 'content_table':
      return { title: '', header: [], rows: [], isComparison: false, position, status: 'published' }
    case 'distinction_table':
      return { title: '', columns: [], rows: [], goldenRule: null, position, status: 'published' }
    case 'rule':
    case 'benefit':
      return { title: '', body: '', position }
  }
}

function fromRow(
  entity: Entity,
  row: Row,
  choices: Row[],
  key: Row | undefined,
  subs: Row[],
  answers: Row[],
): FormState {
  const rowsToText = (value: unknown) =>
    Array.isArray(value) ? (value as string[][]).map((line) => line.join(' | ')) : []
  switch (entity) {
    case 'lesson_block':
      return {
        kind: row.kind,
        sectionId: row.section_id ?? null,
        body: row.body,
        position: row.position,
        status: row.status,
      }
    case 'memorization':
      return {
        body: row.body,
        sectionId: row.section_id ?? null,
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
          return {
            label: sub.label ?? String(index + 1),
            prompt: sub.prompt ?? '',
            commandVerb: sub.command_verb ?? null,
            modelAnswer: answer?.model_answer ?? '',
            criteria: answer?.self_check_criteria ?? [],
            position: sub.position ?? index,
          }
        }),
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
      }
    case 'content_table':
      return {
        title: row.title,
        header: row.header ?? [],
        rows: rowsToText(row.rows),
        isComparison: row.is_comparison_matrix ?? false,
        position: row.position,
        status: row.status,
      }
    case 'distinction_table':
      return {
        title: row.title,
        columns: row.columns ?? [],
        rows: rowsToText(row.rows),
        goldenRule: row.golden_rule ?? null,
        position: row.position,
        status: row.status,
      }
    case 'rule':
    case 'benefit':
      return { title: row.title, body: row.body, position: row.position }
  }
}

/** Convert table-style textarea lines into the string matrix the API expects. */
function tableValues(values: FormState) {
  const lines = (field(values, 'rows') as string[]) ?? []
  return {
    ...values,
    header: (field(values, 'header') as string[]) ?? [],
    columns: (field(values, 'columns') as string[]) ?? [],
    rows: lines
      .filter((line) => line.trim().length > 0)
      .map((line) => line.split('|').map((cell) => cell.trim())),
  }
}

function field(values: FormState, key: string): unknown {
  return values[key]
}

function text(values: FormState, key: string): string {
  const value = values[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.join(', ')
  return ''
}

function num(values: FormState, key: string): number {
  const value = values[key]
  return typeof value === 'number' ? value : Number(value) || 0
}

export function UnitContentEditor({
  unit,
  sections,
  payload,
}: {
  unit: {
    id: string
    title_ar: string
    subtitle_ar: string | null
    is_free: boolean
    status: string
    position: number
  }
  sections: unknown[]
  payload: Record<string, unknown[]>
}) {
  const sectionRows = sections as Row[]
  const router = useRouter()
  const [entity, setEntity] = useState<Entity>('lesson_block')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [values, setValues] = useState<FormState>(() => blank('lesson_block', null, 0))
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [meta, setMeta] = useState({
    title: unit.title_ar,
    subtitle: unit.subtitle_ar ?? '',
    isFree: unit.is_free,
    status: unit.status as 'draft' | 'published' | 'archived',
    position: unit.position,
  })

  function listFor(target: Entity): Row[] {
    switch (target) {
      case 'lesson_block':
        return (payload.blocks ?? []) as Row[]
      case 'memorization':
        return (payload.memorization ?? []) as Row[]
      case 'flashcard':
        return (payload.flashcards ?? []) as Row[]
      case 'practice':
        return (payload.practice ?? []) as Row[]
      case 'exam_question':
        return (payload.examQuestions ?? []) as Row[]
      case 'religious_text':
        return (payload.texts ?? []) as Row[]
      case 'content_table':
        return (payload.tables ?? []) as Row[]
      case 'distinction_table':
        return (payload.distinctionTables ?? []) as Row[]
      case 'rule':
        return (payload.rules ?? []) as Row[]
      case 'benefit':
        return (payload.benefits ?? []) as Row[]
    }
  }

  function labelFor(target: Entity, row: Row): string {
    switch (target) {
      case 'lesson_block':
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

  function startCreate() {
    setEditingId(null)
    setValues(
      blank(entity, sectionRows[0]?.id ? String(sectionRows[0].id) : null, listFor(entity).length),
    )
    setError(null)
    setNotice(null)
  }

  function startEdit(row: Row) {
    setEditingId(String(row.id))
    const choiceRows = (payload.choices ?? []) as Row[]
    const keyRows = (payload.answerKeys ?? []) as Row[]
    const subRows = (payload.examSubQuestions ?? []) as Row[]
    const answerRows = (payload.modelAnswers ?? []) as Row[]
    const practiceChoices = choiceRows.filter((choice) => choice.practice_id === row.id)
    const key = keyRows.find((item) => item.practice_id === row.id)
    const subs = subRows.filter((sub) => sub.question_id === row.id)
    setValues(fromRow(entity, row, practiceChoices, key, subs, answerRows))
    setError(null)
    setNotice(null)
  }

  async function save() {
    setBusy(true)
    setError(null)
    setNotice(null)
    const prepared =
      entity === 'content_table' || entity === 'distinction_table' ? tableValues(values) : values
    const result = await saveContentFn({
      data: { entity, unitId: unit.id, id: editingId, values: prepared },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice('تم الحفظ وإنشاء نسخة من هذا الإصدار.')
    setEditingId(null)
    await router.invalidate()
  }

  async function remove(row: Row) {
    if (!window.confirm('سيتم حذف العنصر (مع إمكانية استرجاعه من النسخ). متابعة؟')) return
    setBusy(true)
    const result = await deleteContentFn({ data: { entity, id: String(row.id) } })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice('تم الحذف الناعم.')
    await router.invalidate()
  }

  async function restoreRevision(revisionId: string) {
    if (!window.confirm('ستُستعاد هذه النسخة للمحتوى المحدد. متابعة؟')) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await restoreRevisionFn({ data: { revisionId } })
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice('تمت استعادة النسخة.')
      setEditingId(null)
      setValues(
        blank(
          entity,
          sectionRows[0]?.id ? String(sectionRows[0].id) : null,
          listFor(entity).length,
        ),
      )
      await router.invalidate()
    } catch {
      setError('تعذرت استعادة النسخة الآن. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  async function saveMeta() {
    setBusy(true)
    setError(null)
    const result = await updateUnitMetaFn({
      data: {
        unitId: unit.id,
        title: meta.title,
        subtitle: meta.subtitle.trim() ? meta.subtitle : null,
        isFree: meta.isFree,
        status: meta.status,
        position: meta.position,
      },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice('تم تحديث بيانات الوحدة.')
    await router.invalidate()
  }

  const rows = listFor(entity)
  const revisions = ((payload.revisions ?? []) as Row[]).filter(
    (revision) => revision.entity_table === TABLE_BY_ENTITY[entity],
  )

  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Card className="space-y-3">
        <h2 className="text-[20px]">بيانات الوحدة</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={meta.title}
              onChange={(event) => setMeta({ ...meta, title: event.target.value })}
            />
          </Field>
          <Field label="العنوان الفرعي">
            <input
              className={inputClass}
              value={meta.subtitle}
              onChange={(event) => setMeta({ ...meta, subtitle: event.target.value })}
            />
          </Field>
          <Field label="الحالة">
            <select
              className={inputClass}
              value={meta.status}
              onChange={(event) =>
                setMeta({ ...meta, status: event.target.value as typeof meta.status })
              }
            >
              <option value="draft">مسودة</option>
              <option value="published">منشورة</option>
              <option value="archived">مؤرشفة</option>
            </select>
          </Field>
          <Field label="الترتيب">
            <input
              type="number"
              className={inputClass}
              value={meta.position}
              onChange={(event) => setMeta({ ...meta, position: Number(event.target.value) })}
            />
          </Field>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            checked={meta.isFree}
            onChange={(event) => setMeta({ ...meta, isFree: event.target.checked })}
            className="h-5 w-5"
          />
          متاحة مجاناً بدون اشتراك
        </label>
        <Button onClick={() => void saveMeta()} disabled={busy}>
          حفظ بيانات الوحدة
        </Button>
      </Card>

      <div className="flex flex-wrap gap-2">
        {ENTITY_LABELS.map((item) => (
          <button
            key={item.entity}
            type="button"
            onClick={() => {
              setEntity(item.entity)
              setEditingId(null)
              setValues(
                blank(item.entity, sectionRows[0]?.id ? String(sectionRows[0].id) : null, 0),
              )
              setNotice(null)
              setError(null)
            }}
            className={`min-h-12 rounded-[8px] border-2 px-3 text-[15px] font-semibold ${
              entity === item.entity
                ? 'border-primary bg-surface-soft text-primary'
                : 'border-border text-muted'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px]">{editingId ? 'تحرير عنصر' : 'عنصر جديد'}</h2>
            <Button tone="secondary" size="sm" onClick={startCreate}>
              عنصر جديد
            </Button>
          </div>
          <EntityForm
            entity={entity}
            values={values}
            setValues={setValues}
            sections={sectionRows}
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void save()} disabled={busy}>
              {busy ? 'جارٍ الحفظ…' : 'حفظ'}
            </Button>
            {editingId ? (
              <Button tone="secondary" onClick={startCreate} disabled={busy}>
                إلغاء التحرير
              </Button>
            ) : null}
          </div>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-[20px]">العناصر ({rows.length})</h2>
          <ul className="max-h-[520px] divide-y divide-border overflow-y-auto">
            {rows.map((row) => (
              <li key={String(row.id)} className="space-y-1 py-2">
                <p className="text-[15px] leading-7">{labelFor(entity, row)}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {row.status ? (
                    <Badge tone={row.status === 'published' ? 'info' : 'warning'}>
                      {String(row.status)}
                    </Badge>
                  ) : null}
                  <button
                    type="button"
                    className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-link underline"
                    onClick={() => startEdit(row)}
                  >
                    تحرير
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-danger underline"
                    onClick={() => void remove(row)}
                  >
                    حذف
                  </button>
                </div>
              </li>
            ))}
            {rows.length === 0 ? (
              <li className="py-3 text-[15px] text-muted">لا توجد عناصر بعد.</li>
            ) : null}
          </ul>
          {revisions.length ? (
            <div className="border-t border-border pt-2">
              <p className="text-[15px] font-semibold text-muted">آخر نسخ هذا النوع</p>
              <ul className="space-y-1">
                {revisions.slice(0, 5).map((revision) => (
                  <li
                    key={String(revision.id)}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 text-[15px] text-muted"
                  >
                    <span>
                      {String(revision.action)} — <bdi dir="ltr">{String(revision.entity_id)}</bdi>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      className="inline-flex min-h-12 items-center px-2 font-semibold text-link underline disabled:opacity-60"
                      onClick={() => void restoreRevision(String(revision.id))}
                    >
                      استعادة
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  )
}

function EntityForm({
  entity,
  values,
  setValues,
  sections,
}: {
  entity: Entity
  values: FormState
  setValues: (next: FormState) => void
  sections: Row[]
}) {
  const sectionRows = sections
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  switch (entity) {
    case 'lesson_block':
    case 'memorization':
      return (
        <div className="space-y-3">
          {entity === 'lesson_block' ? (
            <Field label="نوع المقطع">
              <select
                className={inputClass}
                value={text(values, 'kind')}
                onChange={(event) => update('kind', event.target.value)}
              >
                <option value="narrative">شرح</option>
                <option value="introduction">مقدمة</option>
                <option value="methodology">منهجية</option>
                <option value="memorization">حفظ</option>
              </select>
            </Field>
          ) : null}
          <Field label="القسم">
            <select
              className={inputClass}
              value={text(values, 'sectionId')}
              onChange={(event) => update('sectionId', event.target.value || null)}
            >
              <option value="">بدون قسم</option>
              {sectionRows.map((section) => (
                <option key={String(section.id)} value={String(section.id)}>
                  {String(section.title_ar)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="النص">
            <textarea
              className={`${inputClass} min-h-56`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <PositionStatus values={values} update={update} />
        </div>
      )
    case 'flashcard':
      return (
        <div className="space-y-3">
          <Field label="الوجه">
            <textarea
              className={`${inputClass} min-h-20`}
              value={text(values, 'front')}
              onChange={(event) => update('front', event.target.value)}
            />
          </Field>
          <Field label="الظهر">
            <textarea
              className={`${inputClass} min-h-24`}
              value={text(values, 'back')}
              onChange={(event) => update('back', event.target.value)}
            />
          </Field>
          <Field label="نوع البطاقة">
            <input
              className={inputClass}
              value={text(values, 'cardType')}
              onChange={(event) => update('cardType', event.target.value || null)}
            />
          </Field>
          <PositionStatus values={values} update={update} />
        </div>
      )
    case 'practice':
      return <PracticeForm values={values} setValues={setValues} />
    case 'exam_question':
      return <ExamForm values={values} setValues={setValues} />
    case 'religious_text':
      return (
        <div className="space-y-3">
          <Field label="النوع">
            <select
              className={inputClass}
              value={text(values, 'kind')}
              onChange={(event) => update('kind', event.target.value)}
            >
              <option value="quran">آية</option>
              <option value="hadith">حديث</option>
              <option value="athar">أثر</option>
              <option value="figh_text">نص فقهي</option>
              <option value="historical_document">وثيقة تاريخية</option>
            </select>
          </Field>
          <Field label="النص" hint="لا تُعدّل الآيات أو الأحاديث إلا بنقل حرفي موثّق.">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="المرجع">
              <input
                className={inputClass}
                value={text(values, 'reference')}
                onChange={(event) => update('reference', event.target.value || null)}
              />
            </Field>
            <Field label="السورة">
              <input
                className={inputClass}
                value={text(values, 'surah')}
                onChange={(event) => update('surah', event.target.value || null)}
              />
            </Field>
            <Field label="الآية">
              <input
                className={inputClass}
                value={text(values, 'ayah')}
                onChange={(event) => update('ayah', event.target.value || null)}
              />
            </Field>
            <Field label="تصنيف المصدر الأصلي">
              <input
                className={inputClass}
                value={text(values, 'sourceKind') || text(values, 'kind')}
                readOnly
              />
            </Field>
          </div>
          <PositionStatus values={values} update={update} showStatus={false} />
        </div>
      )
    case 'content_table':
    case 'distinction_table':
      return (
        <div className="space-y-3">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="الأعمدة (مفصولة بفاصلة)">
            <input
              className={inputClass}
              value={(
                (field(values, entity === 'content_table' ? 'header' : 'columns') as string[]) ?? []
              ).join(', ')}
              onChange={(event) =>
                update(
                  entity === 'content_table' ? 'header' : 'columns',
                  event.target.value.split(',').map((cell) => cell.trim()),
                )
              }
            />
          </Field>
          <Field label="الصفوف (كل سطر صف، الخلايا بـ |)">
            <textarea
              className={`${inputClass} min-h-32 font-mono`}
              value={((field(values, 'rows') as string[]) ?? []).join('\n')}
              onChange={(event) => update('rows', event.target.value.split('\n'))}
            />
          </Field>
          {entity === 'distinction_table' ? (
            <Field label="القاعدة الذهبية">
              <textarea
                className={`${inputClass} min-h-16`}
                value={text(values, 'goldenRule')}
                onChange={(event) => update('goldenRule', event.target.value || null)}
              />
            </Field>
          ) : null}
          <PositionStatus values={values} update={update} />
        </div>
      )
    case 'rule':
    case 'benefit':
      return (
        <div className="space-y-3">
          <Field label="العنوان">
            <input
              className={inputClass}
              value={text(values, 'title')}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field label="المحتوى">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'body')}
              onChange={(event) => update('body', event.target.value)}
            />
          </Field>
          <PositionStatus values={values} update={update} showStatus={false} />
        </div>
      )
  }
}

function PositionStatus({
  values,
  update,
  showStatus = true,
}: {
  values: FormState
  update: (key: string, value: unknown) => void
  showStatus?: boolean
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="الترتيب">
        <input
          type="number"
          className={inputClass}
          value={num(values, 'position')}
          onChange={(event) => update('position', Number(event.target.value))}
        />
      </Field>
      {showStatus ? (
        <Field label="الحالة">
          <select
            className={inputClass}
            value={text(values, 'status')}
            onChange={(event) => update('status', event.target.value)}
          >
            <option value="draft">مسودة</option>
            <option value="published">منشورة</option>
            <option value="archived">مؤرشفة</option>
          </select>
        </Field>
      ) : null}
    </div>
  )
}

function PracticeForm({
  values,
  setValues,
}: {
  values: FormState
  setValues: (next: FormState) => void
}) {
  const choices = (field(values, 'choices') as { id: string; body: string }[]) ?? []
  const correctChoiceIds = (field(values, 'correctChoiceIds') as string[]) ?? []
  const selectionMode = text(values, 'selectionMode') || 'single'
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="النوع">
          <select
            className={inputClass}
            value={text(values, 'kind')}
            onChange={(event) => update('kind', event.target.value)}
          >
            <option value="practice">تدريب</option>
            <option value="comprehension">فهم</option>
            <option value="drill">تمرين سريع</option>
          </select>
        </Field>
        <Field label="طريقة الإجابة">
          <select
            className={inputClass}
            value={selectionMode}
            onChange={(event) => {
              const mode = event.target.value
              setValues({
                ...values,
                selectionMode: mode,
                correctChoiceIds:
                  mode === 'open'
                    ? []
                    : mode === 'single'
                      ? correctChoiceIds.slice(0, 1)
                      : correctChoiceIds,
              })
            }}
          >
            <option value="single">اختيار واحد</option>
            <option value="multiple">اختيارات متعددة</option>
            <option value="open">إجابة مفتوحة</option>
          </select>
        </Field>
        <Field label="الصعوبة (1–5)">
          <input
            type="number"
            min={1}
            max={5}
            className={inputClass}
            value={num(values, 'difficulty')}
            onChange={(event) => update('difficulty', Number(event.target.value))}
          />
        </Field>
      </div>
      <Field label="السؤال">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'prompt')}
          onChange={(event) => update('prompt', event.target.value)}
        />
      </Field>

      {selectionMode === 'open' ? (
        <>
          <Field label="الإجابة النموذجية (لا تُرسل قبل تسليم إجابتك)">
            <textarea
              className={`${inputClass} min-h-32`}
              value={text(values, 'modelAnswer')}
              onChange={(event) => update('modelAnswer', event.target.value)}
            />
          </Field>
          <Field label="عناصر التحقق الذاتي (عنصر في كل سطر)">
            <textarea
              className={`${inputClass} min-h-24`}
              value={((field(values, 'selfCheckCriteria') as string[]) ?? []).join('\n')}
              onChange={(event) =>
                update(
                  'selfCheckCriteria',
                  event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                )
              }
            />
          </Field>
        </>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-[15px] font-semibold">
            الخيارات —{' '}
            {selectionMode === 'multiple' ? 'حدّد كل الإجابات الصحيحة' : 'حدّد الإجابة الصحيحة'}
          </legend>
          {choices.map((choice, index) => (
            <div key={choice.id} className="flex items-center gap-2">
              <input
                type={selectionMode === 'multiple' ? 'checkbox' : 'radio'}
                name="correct-choice"
                checked={correctChoiceIds.includes(choice.id)}
                onChange={() => {
                  const nextIds =
                    selectionMode === 'multiple'
                      ? correctChoiceIds.includes(choice.id)
                        ? correctChoiceIds.filter((id) => id !== choice.id)
                        : [...correctChoiceIds, choice.id]
                      : [choice.id]
                  update('correctChoiceIds', nextIds)
                }}
                aria-label={`الخيار ${choice.id} ${selectionMode === 'multiple' ? 'ضمن الإجابات الصحيحة' : 'هو الإجابة الصحيحة'}`}
                className="h-5 w-5"
              />
              <span className="w-5 text-[15px] font-semibold text-muted">{choice.id}</span>
              <input
                className={inputClass}
                value={choice.body}
                onChange={(event) => {
                  const next = choices.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, body: event.target.value } : item,
                  )
                  update('choices', next)
                }}
              />
            </div>
          ))}
        </fieldset>
      )}

      <Field
        label={
          selectionMode === 'open'
            ? 'توجيه منهجي (يظهر بعد التسليم)'
            : 'التفسير (لا يُرسل للطالب قبل الإجابة)'
        }
      >
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'explanation')}
          onChange={(event) => update('explanation', event.target.value)}
        />
      </Field>
      <PositionStatus values={values} update={update} />
    </div>
  )
}

type SubQuestion = {
  label: string
  prompt: string
  commandVerb: string | null
  modelAnswer: string
  criteria: string[]
  position: number
}

function ExamForm({
  values,
  setValues,
}: {
  values: FormState
  setValues: (next: FormState) => void
}) {
  const subs = (field(values, 'subQuestions') as SubQuestion[]) ?? []
  const update = (key: string, value: unknown) => setValues({ ...values, [key]: value })

  function updateSub(index: number, patch: Partial<SubQuestion>) {
    update(
      'subQuestions',
      subs.map((sub, itemIndex) => (itemIndex === index ? { ...sub, ...patch } : sub)),
    )
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="النوع">
          <select
            className={inputClass}
            value={text(values, 'kind')}
            onChange={(event) => update('kind', event.target.value)}
          >
            <option value="bac">بكالوريا</option>
            <option value="suggested">مقترح</option>
            <option value="extraction">استخراج</option>
          </select>
        </Field>
        <Field label="السنة">
          <input
            type="number"
            className={inputClass}
            value={text(values, 'year')}
            onChange={(event) =>
              update('year', event.target.value ? Number(event.target.value) : null)
            }
          />
        </Field>
        <Field label="الموضوع">
          <input
            className={inputClass}
            value={text(values, 'topic')}
            onChange={(event) => update('topic', event.target.value || null)}
          />
        </Field>
      </div>
      <Field label="النص المقترح">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'passage')}
          onChange={(event) => update('passage', event.target.value || null)}
        />
      </Field>
      <Field label="تعليمة الامتحان">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text(values, 'prompt')}
          onChange={(event) => update('prompt', event.target.value)}
        />
      </Field>
      <Field label="تلميح منهجي">
        <textarea
          className={`${inputClass} min-h-16`}
          value={text(values, 'methodologyTip')}
          onChange={(event) => update('methodologyTip', event.target.value || null)}
        />
      </Field>
      <fieldset className="space-y-3">
        <legend className="text-[15px] font-semibold">الأسئلة الفرعية ونماذج الإجابة</legend>
        {subs.map((sub, index) => (
          <div
            key={`sub-${sub.label}-${sub.prompt.slice(0, 12)}`}
            className="space-y-2 rounded-[8px] border border-border p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold text-muted">السؤال {index + 1}</span>
              <button
                type="button"
                className="inline-flex min-h-12 items-center px-2 text-[15px] font-semibold text-danger underline"
                onClick={() =>
                  update(
                    'subQuestions',
                    subs.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
              >
                إزالة
              </button>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <input
                className={inputClass}
                placeholder="الرمز"
                value={sub.label}
                onChange={(event) => updateSub(index, { label: event.target.value })}
              />
              <input
                className={inputClass}
                placeholder="الفعل المطلوب"
                value={sub.commandVerb ?? ''}
                onChange={(event) => updateSub(index, { commandVerb: event.target.value || null })}
              />
              <input
                className={inputClass}
                placeholder="المعايير (مفصولة بفاصلة)"
                value={(sub.criteria ?? []).join(', ')}
                onChange={(event) =>
                  updateSub(index, {
                    criteria: event.target.value
                      .split(',')
                      .map((item) => item.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>
            <textarea
              className={`${inputClass} min-h-16`}
              placeholder="نص السؤال"
              value={sub.prompt}
              onChange={(event) => updateSub(index, { prompt: event.target.value })}
            />
            <textarea
              className={`${inputClass} min-h-24`}
              placeholder="نموذج الإجابة (سري)"
              value={sub.modelAnswer}
              onChange={(event) => updateSub(index, { modelAnswer: event.target.value })}
            />
          </div>
        ))}
        <Button
          tone="secondary"
          size="sm"
          onClick={() =>
            update('subQuestions', [
              ...subs,
              {
                label: String(subs.length + 1),
                prompt: '',
                commandVerb: null,
                modelAnswer: '',
                criteria: [],
                position: subs.length,
              },
            ])
          }
        >
          إضافة سؤال فرعي
        </Button>
      </fieldset>
      <PositionStatus values={values} update={update} />
    </div>
  )
}
