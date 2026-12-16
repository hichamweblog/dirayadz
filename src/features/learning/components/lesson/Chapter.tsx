import { Button } from '#/components/ui/primitives'
import { useReadingPosition } from '../../hooks/use-reading-position'
import type { BookElement } from '../../logic/lesson-elements'
import { BookSegments, ScripturalSourceCard } from './BookSegments'
import { LessonContentTableCard, LessonDistinctionTableCard } from './LessonTablesSection'

export function Chapter({
  current,
  scope,
  done,
}: {
  current: BookElement
  scope: string
  done: boolean
}) {
  const { article, bookmark, resume } = useReadingPosition(`reading:${scope}:${current.id}`)
  return (
    <article className="chapter study-panel space-y-6 p-4 sm:p-6" ref={article}>
      <header className="space-y-3">
        <h2 id="chapter-title" tabIndex={-1} className="text-chapter">
          {current.title}
        </h2>
        {done && <p className="text-base text-success">✓ تمت القراءة</p>}
        {bookmark > 0 && (
          <Button tone="secondary" onClick={resume}>
            العودة إلى موضع القراءة
          </Button>
        )}
        {current.subtitle && <p className="text-lg leading-9 text-muted">{current.subtitle}</p>}
      </header>
      {current.blocks.map((block, index) =>
        block.kind === 'methodology' ? (
          <section
            key={block.id}
            aria-label="المنهجية وقواعد الإجابة"
            className="space-y-2 rounded-card border-2 border-text bg-accent-yellow/35 p-4 shadow-hard-sm"
          >
            <p className="font-heading text-[18px] font-extrabold text-text">
              منهجية الفهم وقواعد الإجابة
            </p>
            <BookSegments
              body={block.body}
              emphasis={block.emphasis}
              leadingHeadingToSkip={!index && current.kind === 'section' ? current.title : null}
            />
          </section>
        ) : (
          <BookSegments
            key={block.id}
            body={block.body}
            emphasis={block.emphasis}
            leadingHeadingToSkip={!index && current.kind === 'section' ? current.title : null}
          />
        ),
      )}
      {current.memorization.map((item) => (
        <div
          key={item.id}
          className="rounded-control border-s-4 border-secondary bg-surface-soft/50 py-2 ps-4 pe-3"
        >
          <BookSegments body={item.body} emphasis={item.emphasis} />
        </div>
      ))}
      {current.tables.map((table) => (
        <LessonContentTableCard key={table.id} table={table} />
      ))}
      {current.distinctionTables.map((table) => (
        <LessonDistinctionTableCard key={table.id} table={table} />
      ))}
      {[
        { title: 'أحكام وفوائد مستنبطة', items: current.rules },
        { title: 'قواعد وإضاءات منهجية للإجابة', items: current.benefits },
      ].map(
        ({ title, items }) =>
          items.length > 0 && (
            <section
              key={title}
              className="rounded-card border-2 border-border bg-surface-soft/60 p-4"
            >
              <h3 className="mb-3 font-heading text-xl font-bold text-secondary">{title}</h3>
              <ul className="lesson-prose list-disc space-y-3 ps-6">
                {items.map((item) => (
                  <li key={item.id}>
                    <strong>{item.title}: </strong>
                    {item.body}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      {current.texts.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-heading text-xl font-bold text-primary">
            النصوص والشواهد الشرعية ({current.texts.length})
          </h3>
          <div className="space-y-3">
            {current.texts.map((item) => (
              <ScripturalSourceCard key={item.id} source={item} />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
