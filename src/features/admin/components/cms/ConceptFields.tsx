import { createContext, useContext } from 'react'
import { inputClass } from '#/components/ui/primitives'

export const Concepts = createContext<{ id: string; title: string }[]>([])

export function PrimaryConcept({
  id,
  change,
}: {
  id: string
  change: (id: string | null) => void
}) {
  const nodes = useContext(Concepts)
  return (
    <label className="block">
      المفهوم الرئيس
      <select className={inputClass} value={id} onChange={(e) => change(e.target.value || null)}>
        <option value="">غير مرتبط</option>
        {id && !nodes.some((n) => n.id === id) ? (
          <option value={id}>مرجع غير متاح: {id}</option>
        ) : null}
        {nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.title}
          </option>
        ))}
      </select>
    </label>
  )
}

export function PartConcepts({ ids, change }: { ids: string[]; change: (ids: string[]) => void }) {
  const nodes = useContext(Concepts)
  const missing = [...new Set(ids)].filter((id) => !nodes.some((n) => n.id === id))
  return (
    <details>
      <summary className="min-h-12 cursor-pointer py-3 font-semibold text-link">
        مفاهيم هذا الجزء ({new Set(ids).size})
      </summary>
      {[...nodes, ...missing.map((id) => ({ id, title: `مرجع غير متاح: ${id}` }))].map((n) => (
        <label className="flex min-h-12 items-center gap-2" key={n.id}>
          <input
            type="checkbox"
            checked={ids.includes(n.id)}
            onChange={(e) =>
              change(e.target.checked ? [...ids, n.id] : ids.filter((i) => i !== n.id))
            }
          />
          {n.title}
        </label>
      ))}
    </details>
  )
}
