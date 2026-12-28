import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { TaskList } from '@/components/tasks/TaskList'
import { fetchUnitExtras } from '@/api/stubs'
import { getUnit } from '@/data/mock'
import { canViewUnit, visibleTasks } from '@/lib/access'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Visit } from '@/types'

export function PersonFile() {
  const { unitId, memberId } = useParams()
  const { currentUser, tasks, refreshTasks } = useApp()
  const unit = unitId ? getUnit(unitId) : undefined
  const member = unit?.members.find((item) => item.id === memberId)
  const allowed = Boolean(unitId && canViewUnit(currentUser, unitId))
  const [visits, setVisits] = useState<Visit[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  useEffect(() => {
    if (!unitId || !allowed) return
    void fetchUnitExtras(unitId, currentUser.id)
      .then((extras) => {
        setVisits(extras.visits.filter((visit) => visit.memberId === memberId))
        setLoadError(null)
      })
      .catch((err: Error) => setLoadError(err.message))
  }, [unitId, memberId, allowed, currentUser.id])

  const personTasks = useMemo(() => {
    if (!unitId || !memberId) return []
    return visibleTasks(
      currentUser,
      tasks.filter((task) => task.unitId === unitId && task.memberId === memberId),
    )
  }, [tasks, unitId, memberId, currentUser])

  if (!unit || !member) {
    return <p className="text-slate-gray">האדם לא נמצא בתיק.</p>
  }
  if (!allowed) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">
          אין הרשאה לצפות באדם זה לפי שיוך יחידות הטיפול.
        </p>
        <Link to="/units" className="mt-3 inline-flex text-signal-blue hover:underline">
          חזרה ליחידות
        </Link>
      </Panel>
    )
  }

  return (
    <div className="page-stack">
      <div className="text-[12px] text-slate-gray">
        <Link to="/units" className="hover:text-ink-navy">
          יחידות טיפול
        </Link>
        <span className="mx-1">/</span>
        <Link to={`/units/${unit.id}`} className="hover:text-ink-navy">
          משפחת {unit.familyName}
        </Link>
        <span className="mx-1">/</span>
        <span>{member.name}</span>
      </div>
      <div>
        <h1 className="page-title">{member.name}</h1>
        <p className="page-lede">
          {member.relation} · משפחת {unit.familyName} · {unit.region}
        </p>
        {member.phone ? (
          <a
            href={`tel:${member.phone}`}
            className="mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-signal-blue hover:underline"
          >
            חיוג {member.phone}
          </a>
        ) : (
          <p className="mt-2 text-[13px] text-mist-gray">אין טלפון בתיק</p>
        )}
      </div>
      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-3">
          <h2 className="text-[16px] font-semibold">משימות של {member.name}</h2>
        </div>
        <TaskList tasks={personTasks} empty="אין משימות גלויות לאדם זה" />
      </Panel>
      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">ביקורים</h2>
        {loadError && (
          <p className="text-[13px] text-danger" role="alert">
            {loadError}
          </p>
        )}
        {visits.length === 0 && !loadError ? (
          <p className="text-[13px] text-slate-gray">אין ביקורים משויכים לאדם זה</p>
        ) : (
          <ul className="space-y-3">
            {visits.map((visit) => (
              <li key={visit.id}>
                <div className="text-[12px] text-mist-gray">
                  {formatDateHe(visit.date)} · {visit.visitedBy}
                </div>
                <p className="text-[14px]">{visit.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Link
        to={`/units/${unit.id}?tab=rehab&memberId=${member.id}`}
        className="inline-flex min-h-11 items-center text-[14px] font-semibold text-signal-blue hover:underline"
      >
        תהליך השיקום של {member.name}
      </Link>
    </div>
  )
}
