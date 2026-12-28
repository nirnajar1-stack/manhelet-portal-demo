import { useMemo, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { searchPortal } from '@/lib/portal-search'
import { useApp } from '@/state/AppContext'

export function SearchResults() {
  const [params] = useSearchParams()
  const query = params.get('q') ?? ''
  const { currentUser, tasks } = useApp()
  const results = useMemo(
    () => searchPortal(currentUser, query, tasks),
    [currentUser, query, tasks],
  )
  const empty =
    results.units.length + results.people.length + results.tasks.length === 0

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">תוצאות חיפוש</h1>
        <p className="page-lede">
          {query.trim()
            ? `חיפוש «${query.trim()}» בהיקף ההרשאה`
            : 'הקלידו שם, יחידה או מספר משימה'}
        </p>
      </div>
      {empty ? (
        <Panel>
          <p className="text-[14px] text-slate-gray">אין תוצאות בהיקף ההרשאה.</p>
        </Panel>
      ) : (
        <>
          <ResultGroup title="יחידות">
            {results.units.map((unit) => (
              <Link key={unit.id} to={`/units/${unit.id}`} className="block px-4 py-3 hover:bg-soft-cyan">
                משפחת {unit.familyName} · {unit.region}
              </Link>
            ))}
          </ResultGroup>
          <ResultGroup title="אנשים">
            {results.people.map(({ unit, member }) => (
              <Link
                key={member.id}
                to={`/units/${unit.id}/people/${member.id}`}
                className="block px-4 py-3 hover:bg-soft-cyan"
              >
                {member.name} · {member.relation} · משפחת {unit.familyName}
              </Link>
            ))}
          </ResultGroup>
          <ResultGroup title="משימות">
            {results.tasks.map((task) => (
              <Link key={task.id} to={`/tasks/${task.id}`} className="block px-4 py-3 hover:bg-soft-cyan">
                {task.number} · {task.title}
              </Link>
            ))}
          </ResultGroup>
        </>
      )}
    </div>
  )
}

function ResultGroup({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const items = Array.isArray(children) ? children : [children]
  if (items.filter(Boolean).length === 0) return null
  return (
    <Panel className="!p-0 overflow-hidden">
      <h2 className="border-b border-hairline px-4 py-3 text-[15px] font-semibold">{title}</h2>
      <div className="divide-y divide-hairline">{children}</div>
    </Panel>
  )
}
