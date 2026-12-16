import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, inputClass } from '#/components/ui/primitives'
import {
  APPROVAL_STATUSES,
  deleteKnowledgeNodeFn,
  deleteOfficialElementFn,
  KNOWLEDGE_CLASSIFICATIONS,
  listReferenceLayerFn,
  saveKnowledgeNodeFn,
  saveOfficialElementFn,
  setSectionObjectiveFn,
  VERIFICATION_METHODS,
} from '#/features/admin/server/reference.fns'

type NodeRow = {
  id: string
  title: string
  classification: string | null
  core_summary: string | null
  explanation: string | null
  didactic_example: string | null
  keywords: string[]
  approval_status: string | null
  official_element_refs: string[]
  section_id: string | null
  position: number
  updated_at: string
}
type ElementRow = {
  id: string
  title: string
  verification: unknown
  position: number
  updated_at: string
}
type SectionRow = {
  id: string
  title: string
  learning_objective: string | null
  position: number
  updated_at: string
}

const CLASS_LABELS: Record<string, string> = {
  conceptual_element: 'عنصر مفاهيمي',
  rule: 'قاعدة',
  evidence: 'دليل',
  term: 'مصطلح',
  method: 'منهجية',
  objective: 'هدف',
}
const APPROVAL_LABELS: Record<string, string> = {
  within_approved_scope: 'ضمن المقرر',
  needs_verification: 'بانتظار التحقق',
  out_of_scope: 'خارج المقرر',
}
const METHOD_LABELS: Record<string, string> = {
  exact: 'مطابقة حرفية',
  fuzzy: 'تطابق تقريبي',
  weak_fuzzy: 'تطابق ضعيف',
  manual: 'تحقّق يدوي',
}

type NodeForm = {
  id: string | null
  title: string
  classification: string
  approvalStatus: string
  coreSummary: string
  explanation: string
  didacticExample: string
  keywords: string
  sectionId: string
  elementRefs: string[]
  position: number
  expectedUpdatedAt: string | null
}
type ElementForm = {
  id: string | null
  title: string
  page: string
  method: string
  note: string
  position: number
  expectedUpdatedAt: string | null
}

function emptyNode(): NodeForm {
  return {
    id: null,
    title: '',
    classification: 'conceptual_element',
    approvalStatus: 'within_approved_scope',
    coreSummary: '',
    explanation: '',
    didacticExample: '',
    keywords: '',
    sectionId: '',
    elementRefs: [],
    position: 0,
    expectedUpdatedAt: null,
  }
}

function emptyElement(): ElementForm {
  return {
    id: null,
    title: '',
    page: '',
    method: '',
    note: '',
    position: 0,
    expectedUpdatedAt: null,
  }
}

function toNodeForm(row: NodeRow): NodeForm {
  return {
    id: row.id,
    title: row.title,
    classification: row.classification ?? 'conceptual_element',
    approvalStatus: row.approval_status ?? 'needs_verification',
    coreSummary: row.core_summary ?? '',
    explanation: row.explanation ?? '',
    didacticExample: row.didactic_example ?? '',
    keywords: (row.keywords ?? []).join('\n'),
    sectionId: row.section_id ?? '',
    elementRefs: row.official_element_refs ?? [],
    position: row.position,
    expectedUpdatedAt: row.updated_at,
  }
}

/** الطبقة المرجعية: عُقد معرفية + عناصر رسمية + هدف كل تقسيم. */
export function ReferenceLayerTab({ unitId }: { unitId: string }) {
  const [nodes, setNodes] = useState<NodeRow[]>([])
  const [elements, setElements] = useState<ElementRow[]>([])
  const [sections, setSections] = useState<SectionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [nodeForm, setNodeForm] = useState<NodeForm | null>(null)
  const [elementForm, setElementForm] = useState<ElementForm | null>(null)
  const [objectives, setObjectives] = useState<Record<string, string>>({})

  const reload = useCallback(async () => {
    setLoading(true)
    const result = await listReferenceLayerFn({ data: { unitId } })
    if (result.ok) {
      setNodes(result.data.nodes as NodeRow[])
      setElements(result.data.elements as ElementRow[])
      setSections(result.data.sections as SectionRow[])
      setObjectives(
        Object.fromEntries(
          (result.data.sections as SectionRow[]).map((section) => [
            section.id,
            section.learning_objective ?? '',
          ]),
        ),
      )
    } else {
      setError(result.message)
    }
    setLoading(false)
  }, [unitId])

  useEffect(() => {
    void reload()
  }, [reload])

  async function saveNode() {
    if (!nodeForm) return
    setBusy(true)
    setError(null)
    const result = await saveKnowledgeNodeFn({
      data: {
        unitId,
        id: nodeForm.id,
        expectedUpdatedAt: nodeForm.expectedUpdatedAt,
        values: {
          title: nodeForm.title,
          classification: nodeForm.classification,
          approvalStatus: nodeForm.approvalStatus,
          coreSummary: nodeForm.coreSummary || null,
          explanation: nodeForm.explanation || null,
          didacticExample: nodeForm.didacticExample || null,
          keywords: nodeForm.keywords
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
          sectionId: nodeForm.sectionId || null,
          officialElementRefs: nodeForm.elementRefs,
          position: nodeForm.position,
        },
      },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice(nodeForm.id ? 'حُدِّثت العُقدة ونُسخت مراجعة.' : 'أُضيفت العُقدة ونُسخت مراجعة.')
    setNodeForm(null)
    await reload()
  }

  async function saveElement() {
    if (!elementForm) return
    setBusy(true)
    setError(null)
    const page = Number.parseInt(elementForm.page, 10)
    const result = await saveOfficialElementFn({
      data: {
        unitId,
        id: elementForm.id,
        expectedUpdatedAt: elementForm.expectedUpdatedAt,
        values: {
          title: elementForm.title,
          position: elementForm.position,
          verification: {
            page: Number.isFinite(page) && page > 0 ? page : null,
            method: elementForm.method || null,
            note: elementForm.note || null,
          },
        },
      },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice(elementForm.id ? 'حُدِّث العنصر الرسمي.' : 'أُضيف العنصر الرسمي.')
    setElementForm(null)
    await reload()
  }

  async function remove(kind: 'node' | 'element', id: string) {
    setBusy(true)
    setError(null)
    const result =
      kind === 'node'
        ? await deleteKnowledgeNodeFn({ data: { id } })
        : await deleteOfficialElementFn({ data: { id } })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice('حُذفت المراجعة قابلة للاسترجاع من سجل النسخ.')
    await reload()
  }

  async function saveObjective(section: SectionRow) {
    setBusy(true)
    setError(null)
    const result = await setSectionObjectiveFn({
      data: {
        sectionId: section.id,
        objective: objectives[section.id] ?? '',
        expectedUpdatedAt: section.updated_at,
      },
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNotice(`حُفظ هدف التقسيم: ${section.title}`)
    await reload()
  }

  return (
    <div className="space-y-5">
      {error ? (
        <Alert tone="danger" title="تعذّر الحفظ">
          {error}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {loading ? <p className="text-muted">تحميل الطبقة المرجعية…</p> : null}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl font-extrabold text-primary">العُقد المعرفية ({nodes.length})</h3>
          <Button size="sm" onClick={() => setNodeForm(emptyNode())} disabled={busy}>
            عُقدة جديدة
          </Button>
        </div>
        {nodes.length === 0 && !loading ? (
          <p className="text-muted">
            لا عُقد بعد: بدونها لا يمكن ربط التمارين والأسئلة بتقسيم، فتتوقف مراحل التدريب والإتقان.
          </p>
        ) : null}
        <ul className="divide-y divide-border">
          {nodes.map((node) => (
            <li key={node.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="font-semibold">{node.title}</p>
                <p className="text-[14px] text-muted">
                  {CLASS_LABELS[node.classification ?? ''] ?? node.classification ?? '—'} ·{' '}
                  {sections.find((section) => section.id === node.section_id)?.title ?? 'بلا تقسيم'}{' '}
                  · <bdi dir="ltr">{node.id}</bdi>
                </p>
              </div>
              <Badge
                tone={node.approval_status === 'within_approved_scope' ? 'success' : 'warning'}
              >
                {APPROVAL_LABELS[node.approval_status ?? ''] ?? node.approval_status ?? '—'}
              </Badge>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() => setNodeForm(toNodeForm(node))}
                  disabled={busy}
                >
                  تحرير
                </Button>
                <Button
                  size="sm"
                  tone="danger"
                  onClick={() => void remove('node', node.id)}
                  disabled={busy}
                >
                  حذف
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {nodeForm ? (
          <form
            className="space-y-3 rounded-card border-2 border-text bg-surface-soft p-4"
            onSubmit={(event) => {
              event.preventDefault()
              void saveNode()
            }}
          >
            <label className="block text-[15px]">
              العنوان
              <input
                className={inputClass}
                value={nodeForm.title}
                onChange={(event) => setNodeForm({ ...nodeForm, title: event.target.value })}
                required
                maxLength={240}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[15px]">
                التصنيف
                <select
                  className={inputClass}
                  value={nodeForm.classification}
                  onChange={(event) =>
                    setNodeForm({ ...nodeForm, classification: event.target.value })
                  }
                >
                  {KNOWLEDGE_CLASSIFICATIONS.map((value) => (
                    <option key={value} value={value}>
                      {CLASS_LABELS[value] ?? value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[15px]">
                حالة الاعتماد
                <select
                  className={inputClass}
                  value={nodeForm.approvalStatus}
                  onChange={(event) =>
                    setNodeForm({ ...nodeForm, approvalStatus: event.target.value })
                  }
                >
                  {APPROVAL_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {APPROVAL_LABELS[value] ?? value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[15px]">
                التقسيم
                <select
                  className={inputClass}
                  value={nodeForm.sectionId}
                  onChange={(event) => setNodeForm({ ...nodeForm, sectionId: event.target.value })}
                >
                  <option value="">بلا تقسيم</option>
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-[15px]">
              الملخّص
              <textarea
                className={inputClass}
                rows={2}
                value={nodeForm.coreSummary}
                onChange={(event) => setNodeForm({ ...nodeForm, coreSummary: event.target.value })}
              />
            </label>
            <label className="block text-[15px]">
              الشرح
              <textarea
                className={inputClass}
                rows={3}
                value={nodeForm.explanation}
                onChange={(event) => setNodeForm({ ...nodeForm, explanation: event.target.value })}
              />
            </label>
            <label className="block text-[15px]">
              مثال تعليمي
              <textarea
                className={inputClass}
                rows={2}
                value={nodeForm.didacticExample}
                onChange={(event) =>
                  setNodeForm({ ...nodeForm, didacticExample: event.target.value })
                }
              />
            </label>
            <label className="block text-[15px]">
              كلمات مفتاحية (سطر لكل كلمة)
              <textarea
                className={inputClass}
                rows={3}
                value={nodeForm.keywords}
                onChange={(event) => setNodeForm({ ...nodeForm, keywords: event.target.value })}
              />
            </label>
            <fieldset className="rounded-field border border-border p-3">
              <legend className="px-1 text-[15px] font-semibold">العناصر الرسمية المرتبطة</legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {elements.map((element) => (
                  <label key={element.id} className="flex min-h-10 items-center gap-2 text-[15px]">
                    <input
                      type="checkbox"
                      checked={nodeForm.elementRefs.includes(element.id)}
                      onChange={(event) =>
                        setNodeForm({
                          ...nodeForm,
                          elementRefs: event.target.checked
                            ? [...nodeForm.elementRefs, element.id]
                            : nodeForm.elementRefs.filter((id) => id !== element.id),
                        })
                      }
                    />
                    {element.title}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex items-end gap-3">
              <label className="block text-[15px]">
                الترتيب
                <input
                  className={inputClass}
                  type="number"
                  min={0}
                  value={nodeForm.position}
                  onChange={(event) =>
                    setNodeForm({ ...nodeForm, position: Number(event.target.value) || 0 })
                  }
                />
              </label>
              <Button type="submit" disabled={busy}>
                {busy ? 'جارٍ الحفظ…' : 'حفظ العُقدة'}
              </Button>
              <Button
                type="button"
                tone="secondary"
                onClick={() => setNodeForm(null)}
                disabled={busy}
              >
                إلغاء
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl font-extrabold text-primary">
            العناصر الرسمية ({elements.length})
          </h3>
          <Button size="sm" onClick={() => setElementForm(emptyElement())} disabled={busy}>
            عنصر جديد
          </Button>
        </div>
        <p className="text-[14px] text-muted">
          حقل التحقّق يُخزَّن كما هو في المقرر: صفحة + طريقة مطابقة. لا نص ديني يُخترع هنا.
        </p>
        <ul className="divide-y divide-border">
          {elements.map((element) => {
            const info = verificationInfo(element.verification)
            return (
              <li
                key={element.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{element.title}</p>
                  <p className="text-[14px] text-muted">
                    {info.page ? `ص ${info.page}` : 'بلا صفحة'} · {info.methodLabel ?? 'بلا طريقة'}{' '}
                    · <bdi dir="ltr">{element.id}</bdi>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    tone="secondary"
                    disabled={busy}
                    onClick={() =>
                      setElementForm({
                        id: element.id,
                        title: element.title,
                        page: info.page === null ? '' : String(info.page),
                        method: info.method ?? '',
                        note: info.note ?? '',
                        position: element.position,
                        expectedUpdatedAt: element.updated_at,
                      })
                    }
                  >
                    تحرير
                  </Button>
                  <Button
                    size="sm"
                    tone="danger"
                    disabled={busy}
                    onClick={() => void remove('element', element.id)}
                  >
                    حذف
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
        {elementForm ? (
          <form
            className="space-y-3 rounded-card border-2 border-text bg-surface-soft p-4"
            onSubmit={(event) => {
              event.preventDefault()
              void saveElement()
            }}
          >
            <label className="block text-[15px]">
              العنوان
              <input
                className={inputClass}
                value={elementForm.title}
                onChange={(event) => setElementForm({ ...elementForm, title: event.target.value })}
                required
                maxLength={240}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[15px]">
                صفحة المقرر
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  value={elementForm.page}
                  onChange={(event) => setElementForm({ ...elementForm, page: event.target.value })}
                />
              </label>
              <label className="block text-[15px]">
                طريقة التحقّق
                <select
                  className={inputClass}
                  value={elementForm.method}
                  onChange={(event) =>
                    setElementForm({ ...elementForm, method: event.target.value })
                  }
                >
                  <option value="">غير محدّدة</option>
                  {VERIFICATION_METHODS.map((value) => (
                    <option key={value} value={value}>
                      {METHOD_LABELS[value] ?? value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[15px]">
                الترتيب
                <input
                  className={inputClass}
                  type="number"
                  min={0}
                  value={elementForm.position}
                  onChange={(event) =>
                    setElementForm({ ...elementForm, position: Number(event.target.value) || 0 })
                  }
                />
              </label>
            </div>
            <label className="block text-[15px]">
              ملاحظة التحقّق
              <input
                className={inputClass}
                value={elementForm.note}
                onChange={(event) => setElementForm({ ...elementForm, note: event.target.value })}
                maxLength={600}
              />
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? 'جارٍ الحفظ…' : 'حفظ العنصر'}
              </Button>
              <Button
                type="button"
                tone="secondary"
                onClick={() => setElementForm(null)}
                disabled={busy}
              >
                إلغاء
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <h3 className="text-xl font-extrabold text-primary">هدف كل محور</h3>
        <p className="text-[14px] text-muted">
          الهدف التعلماتي للمحور يوجّه بناء الشرح، التسميع، وتقويم «أجب بمنهجية» ولا يُشتق تلقائيًا.
        </p>
        {sections.map((section) => (
          <div key={section.id} className="flex flex-wrap items-end gap-3">
            <label className="block min-w-[280px] flex-1 text-[15px]">
              {section.title}
              <input
                className={inputClass}
                value={objectives[section.id] ?? ''}
                onChange={(event) =>
                  setObjectives({ ...objectives, [section.id]: event.target.value })
                }
                maxLength={1200}
                placeholder="أن يستطيع المتعلّم أن…"
              />
            </label>
            <Button size="sm" disabled={busy} onClick={() => void saveObjective(section)}>
              حفظ الهدف
            </Button>
          </div>
        ))}
      </Card>
    </div>
  )
}

function verificationInfo(value: unknown): {
  page: number | null
  method: string | null
  note: string | null
  methodLabel: string | null
} {
  const row =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  const page = typeof row.page === 'number' ? row.page : Number.parseInt(String(row.page ?? ''), 10)
  const method = typeof row.method === 'string' ? row.method : null
  const note = typeof row.note === 'string' ? row.note : null
  return {
    page: Number.isFinite(page) ? page : null,
    method,
    note,
    methodLabel: method ? (METHOD_LABELS[method] ?? method) : null,
  }
}
