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
    results.units.length + results.people.length + results.tasks.length + results.goals.length === 0

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">תוצאות חיפוש</h1>
        <p className="page-lede">
          {query.trim()
            ? `עבור «${query.trim()}»`
            : 'הקלידו שם, יחידה או מספר משימה'}
        </p>
      </div>
      {empty ? (
        <Panel>
          <p className="text-[14px] text-slate-gray">לא נמצאו תוצאות.</p>
        </Panel>
      ) : (
        <>
          <ResultGroup title="אנשים">
            {results.people.map(({ unit, member }) => (
              <Link
                key={member.id}
                to={`/units/${unit.id}/people/${member.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-soft-cyan"
              >
                <span>
                  <span className="block font-semibold text-ink-navy">{member.name}</span>
                  <span className="text-[12px] text-slate-gray">
                    {member.relation} · משפחת {unit.familyName}
                  </span>
                </span>
                <span className="text-[13px] font-semibold text-signal-blue">פתיחה</span>
              </Link>
            ))}
          </ResultGroup>
          <ResultGroup title="מטרות שיקום">
            {results.goals.map(({ member, goal }) => (
              <Link key={goal.id} to={`/rehab/goals/${goal.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-soft-cyan">
                <span>
                  <span className="block font-semibold text-ink-navy">{goal.nameHe}</span>
                  <span className="text-[12px] text-slate-gray">{member.name}</span>
                </span>
                <span className="text-[13px] font-semibold text-signal-blue">פתיחה</span>
              </Link>
            ))}
          </ResultGroup>
          <ResultGroup title="משימות">
            {results.tasks.map((task) => (
              <Link
                key={task.id}
                to={`/tasks/${task.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-soft-cyan"
              >
                <span>
                  <span className="block font-semibold text-ink-navy">{task.title}</span>
                  <span className="text-[12px] text-slate-gray">{task.number}</span>
                </span>
                <span className="text-[13px] font-semibold text-signal-blue">פתיחה</span>
              </Link>
            ))}
          </ResultGroup>
          <ResultGroup title="משפחות">
            {results.units.map((unit) => (
              <Link
                key={unit.id}
                to={`/units/${unit.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-soft-cyan"
              >
                <span>
                  <span className="block font-semibold text-ink-navy">משפחת {unit.familyName}</span>
                  <span className="text-[12px] text-slate-gray">{unit.region}</span>
                </span>
                <span className="text-[13px] font-semibold text-signal-blue">פתיחה</span>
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
