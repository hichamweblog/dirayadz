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
      {current.blocks.map((block, index) => (
        <BookSegments
          key={block.id}
          body={block.body}
          leadingHeadingToSkip={!index && current.kind === 'section' ? current.title : null}
        />
      ))}
      {current.memorization.map((item) => (
        <div key={item.id} className="border-s-4 border-secondary ps-4">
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
        { title: 'فوائد وإضاءات منهجية', items: current.benefits },
      ].map(
        ({ title, items }) =>
          items.length > 0 && (
            <section key={title}>
              <h3 className="mb-3 text-2xl text-secondary">{title}</h3>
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
        <details>
          <summary className="py-3 font-semibold text-link">
            النصوص والشواهد الشرعية ({current.texts.length})
          </summary>
          {current.texts.map((item) => (
            <ScripturalSourceCard key={item.id} source={item} />
          ))}
        </details>
      )}
    </article>
  )
}
