import { useState } from 'react'
import { CheckIcon } from '#/components/layout/icons'
import { Alert, Badge, Button, Card, ProgressBar, SectionTitle } from '#/components/ui/primitives'
import type {
  ContentTable,
  DistinctionTable,
  EnrichmentItem,
  LessonBlock,
  LessonSection,
  ReligiousText,
} from '#/features/learning/server/lesson.fns'

type LessonData = {
  unitTitle: string
  objective: string | null
  sections: LessonSection[]
  blocks: LessonBlock[]
  memorization: { id: string; body: string; emphasis: { text: string }[] }[]
  tables: ContentTable[]
  distinctionTables: DistinctionTable[]
  texts: ReligiousText[]
  rules: EnrichmentItem[]
  benefits: EnrichmentItem[]
  readingCompletedAt: string | null
  completedSectionIds: string[]
  lastItemId: string | null
}

export function LessonReader({
  data,
  onCompleteReading,
  onCompleteSection,
  onTouchSection,
  completing,
}: {
  data: LessonData
  onCompleteReading: () => void
  onCompleteSection: (sectionId: string) => Promise<void> | void
  onTouchSection: (sectionId: string) => void
  completing: boolean
}) {
  const [completedIds, setCompletedIds] = useState<string[]>(data.completedSectionIds)
  const [savingSection, setSavingSection] = useState<string | null>(null)

  const introduction = data.blocks.filter((block) => block.kind === 'introduction')
  const narrative = data.blocks.filter((block) => block.kind === 'narrative')
  const methodology = data.blocks.filter((block) => block.kind === 'methodology')
  const sectionIds = new Set(data.sections.map((section) => section.id))
  const unsectionedNarrative = narrative.filter(
    (block) => !block.sectionId || !sectionIds.has(block.sectionId),
  )
  const quran = data.texts.filter((text) => text.kind === 'quran')
  const hadith = data.texts.filter((text) => text.kind === 'hadith')
  const other = data.texts.filter((text) => text.kind !== 'quran' && text.kind !== 'hadith')

  const sectionCount = data.sections.length
  const sectionPct = sectionCount > 0 ? Math.round((completedIds.length / sectionCount) * 100) : 0

  async function markSection(sectionId: string) {
    if (completedIds.includes(sectionId) || savingSection) return
    setSavingSection(sectionId)
    try {
      await onCompleteSection(sectionId)
      setCompletedIds((current) =>
        current.includes(sectionId) ? current : [...current, sectionId],
      )
    } finally {
      setSavingSection(null)
    }
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      {data.objective ? (
        <Card className="bg-surface-soft">
          <p className="text-[15px] font-semibold text-secondary">هدف الوحدة</p>
          <p className="mt-1 lesson-prose text-[18px]">{data.objective}</p>
        </Card>
      ) : null}

      {sectionCount > 0 ? (
        <Card className="space-y-2">
          <ProgressBar
            value={sectionPct}
            label={`تقدّم القراءة (${completedIds.length} من ${sectionCount} أقسام)`}
          />
          {data.lastItemId ? (
            <p className="text-[15px] text-muted">
              آخر قسم توقفت عنده:{' '}
              {data.sections.find((s) => s.id === data.lastItemId)?.title ?? data.lastItemId}
            </p>
          ) : null}
        </Card>
      ) : null}

      {introduction.length > 0 ? (
        <section>
          <SectionTitle title="تقديم" />
          <div className="space-y-3">
            {introduction.map((block) => (
              <p key={block.id} className="lesson-prose">
                {block.body}
              </p>
            ))}
          </div>
        </section>
      ) : null}

      {data.sections.map((section) => {
        const blocks = narrative.filter((block) => block.sectionId === section.id)
        const fallback = data.sections.length === 0 ? narrative : blocks
        const isDone = completedIds.includes(section.id)
        return (
          <CollapsibleSection
            key={section.id}
            title={section.title}
            intro={section.intro}
            done={isDone}
            defaultOpen={data.lastItemId ? data.lastItemId === section.id : true}
            onToggle={(open) => {
              if (open) onTouchSection(section.id)
            }}
          >
            {fallback.map((block) => (
              <BlockBody key={block.id} block={block} />
            ))}
            {fallback.length === 0 ? (
              <p className="text-[16px] text-muted">لا يوجد شرح بعد لهذا القسم.</p>
            ) : null}
            <div className="pt-2">
              {isDone ? (
                <p className="flex items-center gap-2 text-[15px] font-semibold text-success">
                  <CheckIcon className="h-4 w-4" /> أتممت قراءة هذا القسم
                </p>
              ) : (
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={savingSection === section.id}
                  onClick={() => void markSection(section.id)}
                >
                  {savingSection === section.id ? 'جارٍ الحفظ…' : 'تحديد القسم كمقروء'}
                </Button>
              )}
            </div>
          </CollapsibleSection>
        )
      })}

      {data.sections.length === 0 && narrative.length > 0 ? (
        <CollapsibleSection title="الشرح" defaultOpen>
          {narrative.map((block) => (
            <BlockBody key={block.id} block={block} />
          ))}
        </CollapsibleSection>
      ) : null}

      {data.sections.length > 0 && unsectionedNarrative.length > 0 ? (
        <CollapsibleSection title="شروحات إضافية" defaultOpen={false}>
          {unsectionedNarrative.map((block) => (
            <BlockBody key={block.id} block={block} />
          ))}
        </CollapsibleSection>
      ) : null}

      {data.tables.length > 0 ? (
        <section>
          <SectionTitle title="الجداول" hint="جداول تنظيمية ومقارنات." />
          <div className="space-y-4">
            {data.tables.map((table) => (
              <DataTable key={table.id} table={table} />
            ))}
          </div>
        </section>
      ) : null}

      {data.distinctionTables.length > 0 ? (
        <section>
          <SectionTitle title="جداول التمييز" hint="لفصل المفاهيم المتشابهة بضابط واضح." />
          <div className="space-y-5">
            {data.distinctionTables.map((table) => (
              <DistinctionTableView key={table.id} table={table} />
            ))}
          </div>
        </section>
      ) : null}

      {data.texts.length > 0 ? (
        <section>
          <SectionTitle title="السند الشرعي" hint="النصوص محفوظة كما وردت في المصدر المدقق." />
          <div className="space-y-4">
            {quran.map((text) => (
              <figure
                key={text.id}
                className="rounded-[12px] border border-border bg-surface-soft p-5"
              >
                <blockquote className="quran-text">{text.body}</blockquote>
                <figcaption className="mt-3 text-center text-[15px] text-muted">
                  {text.surah ? <span className="font-semibold">{text.surah}</span> : null}
                  {text.reference ? <span> — {text.reference}</span> : null}
                </figcaption>
              </figure>
            ))}
            {hadith.map((text) => (
              <figure key={text.id} className="rounded-[12px] border border-border p-5">
                <blockquote className="hadith-text">{text.body}</blockquote>
                <figcaption className="mt-2 text-[15px] text-muted">{text.reference}</figcaption>
              </figure>
            ))}
            {other.map((text) => (
              <figure key={text.id} className="rounded-[12px] border border-border p-4">
                <blockquote className="lesson-prose">{text.body}</blockquote>
                <figcaption className="mt-2 text-[15px] text-muted">{text.reference}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {data.memorization.length > 0 ? (
        <CollapsibleSection title="ملخص الحفظ" defaultOpen>
          <ul className="space-y-3">
            {data.memorization.map((item, index) => (
              <li key={item.id} className="rounded-[8px] bg-surface-soft p-3">
                <p className="text-[15px] font-semibold text-secondary">النقطة {index + 1}</p>
                <p className="lesson-prose mt-1 text-[18px]">{item.body}</p>
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      ) : null}

      {methodology.length > 0 ? (
        <CollapsibleSection title="توجيه منهجي">
          {methodology.map((block) => (
            <BlockBody key={block.id} block={block} />
          ))}
        </CollapsibleSection>
      ) : null}

      {data.rules.length > 0 || data.benefits.length > 0 ? (
        <section className="grid gap-4 md:grid-cols-2">
          {data.rules.length > 0 ? (
            <EnrichmentList title="قواعد منهجية" items={data.rules} />
          ) : null}
          {data.benefits.length > 0 ? <EnrichmentList title="فوائد" items={data.benefits} /> : null}
        </section>
      ) : null}

      <Card className="sticky bottom-20 z-10 flex flex-col gap-3 border-primary/30 bg-canvas shadow-sm md:static">
        {data.readingCompletedAt ? (
          <p className="flex items-center gap-2 text-[16px] font-semibold text-success">
            <CheckIcon /> أتممت قراءة هذا الدرس. القراءة وحدها لا تعني الإتقان — جرّب التدريب
            والمراجعة.
          </p>
        ) : (
          <>
            <p className="text-[16px] text-muted">
              عند الانتهاء، ضع علامة إتمام القراءة. تُسجّل القراءة كمؤشر منفصل عن التدريب والذاكرة.
            </p>
            <button
              type="button"
              onClick={onCompleteReading}
              disabled={completing}
              className="inline-flex h-[52px] items-center justify-center gap-2 rounded-[8px] bg-primary px-5 text-[17px] font-semibold text-on-primary disabled:opacity-60"
            >
              <CheckIcon /> {completing ? 'جارٍ الحفظ…' : 'أتممت قراءة الدرس'}
            </button>
          </>
        )}
      </Card>
    </div>
  )
}

function BlockBody({ block }: { block: LessonBlock }) {
  return (
    <div>
      <p className="lesson-prose">{block.body}</p>
      {block.emphasis.length > 0 ? (
        <p className="mt-1 flex flex-wrap gap-1.5">
          {block.emphasis.slice(0, 4).map((item) => (
            <span
              key={item.text}
              className="rounded-full bg-surface-soft px-2 py-0.5 text-[15px] text-secondary"
            >
              {item.text}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  )
}

function CollapsibleSection({
  title,
  intro,
  done = false,
  defaultOpen = false,
  onToggle,
  children,
}: {
  title: string
  intro?: string | null
  done?: boolean
  defaultOpen?: boolean
  onToggle?: (open: boolean) => void
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="rounded-[12px] border border-border">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          onToggle?.(next)
        }}
        aria-expanded={open}
        className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4 py-3 text-start"
      >
        <span className="flex flex-wrap items-center gap-2 text-[20px] font-semibold">
          <span>{title}</span>
          {done ? <Badge tone="success">مقروء</Badge> : null}
        </span>
        <span aria-hidden="true" className="text-[18px] text-muted">
          {open ? '−' : '+'}
        </span>
      </button>
      {open ? (
        <div className="space-y-4 border-t border-border px-4 py-4">
          {intro ? <p className="text-[17px] text-muted">{intro}</p> : null}
          {children}
        </div>
      ) : null}
    </section>
  )
}

function withUniqueKeys<T>(items: T[], makeBase: (item: T) => string): { key: string; value: T }[] {
  const counts = new Map<string, number>()
  return items.map((value) => {
    const base = makeBase(value)
    const count = (counts.get(base) ?? 0) + 1
    counts.set(base, count)
    return { key: count === 1 ? base : `${base}#${count}`, value }
  })
}

function DataTable({ table }: { table: ContentTable }) {
  const rows = withUniqueKeys(table.rows, (row) => `${table.id}-r-${row.join('|')}`)
  return (
    <div className="overflow-hidden rounded-[12px] border border-border">
      <p className="bg-surface-soft px-4 py-2 text-[17px] font-semibold">{table.title}</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-start text-[16px]">
          <thead>
            <tr>
              {withUniqueKeys(table.header, (cell) => `${table.id}-h-${cell}`).map((cell) => (
                <th
                  key={cell.key}
                  scope="col"
                  className="border-b border-border bg-surface-soft/60 px-3 py-2 text-start font-semibold"
                >
                  {cell.value}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="align-top">
                {withUniqueKeys(row.value, (cell) => `${row.key}-${cell}`).map((cell) => (
                  <td key={cell.key} className="border-b border-border px-3 py-2 leading-7">
                    {cell.value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function DistinctionTableView({ table }: { table: DistinctionTable }) {
  const columnKeys = table.columns.map((_, index) => `col_${index + 1}`)
  const rows = withUniqueKeys(table.rows, (row) => `${table.id}-dr-${Object.values(row).join('|')}`)
  return (
    <div className="space-y-2">
      <h3 className="text-[19px] font-semibold">{table.title}</h3>
      <div className="overflow-x-auto rounded-[12px] border border-border">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr>
              {withUniqueKeys(table.columns, (column) => `${table.id}-dc-${column}`).map(
                (column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="border-b border-border bg-surface-soft px-3 py-2 text-start font-semibold"
                  >
                    {column.value}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="align-top">
                {columnKeys.map((key) => (
                  <td
                    key={`${row.key}-${key}`}
                    className="border-b border-border px-3 py-2 leading-7"
                  >
                    {row.value[key] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.goldenRule ? (
        <Alert tone="info" title="الضابط الذهبي">
          {table.goldenRule}
        </Alert>
      ) : null}
    </div>
  )
}

function EnrichmentList({ title, items }: { title: string; items: EnrichmentItem[] }) {
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[19px] font-semibold">{title}</h3>
        <Badge>{items.length}</Badge>
      </div>
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id}>
            <p className="text-[16px] font-semibold text-text">{item.title}</p>
            <p className="mt-1 text-[16px] leading-7 text-muted">{item.body}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}
