import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { TaskList } from '@/components/tasks/TaskList'
import { fetchUnitExtras } from '@/api/stubs'
import { getUnit, getUser, programs } from '@/data/mock'
import { canCreateTask, canRecordVisit, canViewUnit, visibleTasks } from '@/lib/access'
import {
  listGoalsForMember,
  resolveActorFromPortalUser,
} from '@/lib/rehab-workflow/store'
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
        setVisits(
          extras.visits.filter(
            (visit) =>
              visit.memberId === memberId ||
              visit.participantMemberIds?.includes(memberId ?? ''),
          ),
        )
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

  const goals = useMemo(() => {
    if (!memberId || !allowed) return []
    try {
      return listGoalsForMember(memberId, resolveActorFromPortalUser(currentUser))
    } catch {
      return []
    }
  }, [memberId, allowed, currentUser])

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

  const matam = getUser(unit.matamId)
  const registrations = programs.flatMap((program) => {
    const participant = program.participants?.find((item) => item.name === member.name)
    const unitStatus = program.unitStatuses?.find(
      (item) => item.familyName === unit.familyName,
    )
    if (!participant && !unitStatus) return []
    return [{ program, participant, unitStatus }]
  })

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
        <div className="mt-3 flex flex-wrap gap-2">
          {canCreateTask(currentUser) && (
            <Link
              to={`/tasks/new?unitId=${unit.id}&memberId=${member.id}`}
              className="inline-flex min-h-11 items-center rounded-md bg-ink-navy px-3 text-[13px] font-semibold text-paper"
            >
              משימה חדשה לאדם
            </Link>
          )}
          {canRecordVisit(currentUser) && (
            <Link
              to={`/units/${unit.id}?tab=visits&action=visit&memberId=${member.id}`}
              className="inline-flex min-h-11 items-center rounded-md border border-hairline px-3 text-[13px] font-semibold text-ink-navy"
            >
              תיעוד ביקור
            </Link>
          )}
        </div>
      </div>

      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">תמונת מצב</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-[12px] text-mist-gray">עבודה פתוחה</dt>
            <dd>
              {personTasks.find((task) => task.status !== 'done' && task.status !== 'closed') ? (
                <Link
                  className="font-semibold text-signal-blue hover:underline"
                  to={`/tasks/${personTasks.find((task) => task.status !== 'done' && task.status !== 'closed')!.id}`}
                >
                  {personTasks.find((task) => task.status !== 'done' && task.status !== 'closed')!.title}
                </Link>
              ) : (
                'אין משימה פתוחה'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">ביקור אחרון</dt>
            <dd>
              {visits[0] ? (
                <Link
                  className="font-semibold text-signal-blue hover:underline"
                  to={`/units/${unit.id}/visits/${visits[0].id}`}
                >
                  {formatDateHe(visits[0].date)}
                </Link>
              ) : (
                'אין ביקור בתיק'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">שיקום</dt>
            <dd>
              {goals[0] ? (
                <Link className="font-semibold text-signal-blue hover:underline" to={`/rehab/goals/${goals[0].id}`}>
                  {goals[0].nameHe}
                </Link>
              ) : (
                'אין מטרת שיקום'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">חסר בתיק</dt>
            <dd>
              {[
                !member.phone ? 'אין טלפון' : null,
                visits.length === 0 ? 'אין ביקור' : null,
                goals.length === 0 ? 'אין מטרת שיקום' : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'אין חוסר ידוע בנתוני האבטיפוס'}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">פרטים ושיוך</h2>
        <dl className="grid gap-2 text-[14px] sm:grid-cols-2">
          <div>
            <dt className="text-[12px] text-mist-gray">קרבה</dt>
            <dd>{member.relation}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">טלפון</dt>
            <dd>
              {member.phone ? (
                <a className="font-semibold text-signal-blue hover:underline" href={`tel:${member.phone}`}>
                  {member.phone}
                </a>
              ) : (
                'אין טלפון בתיק'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">יחידת טיפול</dt>
            <dd>
              <Link className="font-semibold text-signal-blue hover:underline" to={`/units/${unit.id}`}>
                משפחת {unit.familyName}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">מת״ם אחראי</dt>
            <dd>{matam?.name ?? 'לא צוין'}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[13px] text-slate-gray">
          שיוך מלווה ליחידה ממתין להכרעה 07. אחראי מטרת השיקום מוצג ליד כל מטרה.
        </p>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-3">
          <h2 className="text-[16px] font-semibold">מטרות שיקום</h2>
        </div>
        {goals.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-slate-gray">אין מטרת שיקום לאדם זה</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {goals.map((goal) => (
              <li key={goal.id}>
                <Link
                  to={`/rehab/goals/${goal.id}`}
                  className="block px-4 py-3 hover:bg-soft-cyan"
                >
                  <div className="font-semibold text-signal-blue">{goal.nameHe}</div>
                  <div className="text-[12px] text-slate-gray">
                    אחראי {goal.ownerNameHe} · {goal.mgmtStatus}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">תוכניות והטבות</h2>
        {registrations.length === 0 ? (
          <p className="text-[13px] text-slate-gray">
            אין רשומת זכאות אישית בנתוני האבטיפוס לאדם זה.
          </p>
        ) : (
          <ul className="space-y-2">
            {registrations.map(({ program, participant, unitStatus }) => (
              <li key={program.id}>
                <Link to="/programs" className="font-semibold text-signal-blue hover:underline">
                  {program.title}
                </Link>
                <p className="text-[12px] text-slate-gray">
                  {participant
                    ? `משתתף: ${participant.status ?? participant.action ?? 'רשום'}`
                    : `סטטוס היחידה: ${unitStatus?.status}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-3">
          <h2 className="text-[16px] font-semibold">משימות של {member.name}</h2>
        </div>
        <TaskList tasks={personTasks} empty="אין משימות גלויות לאדם זה" />
      </Panel>

      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">היסטוריית פעילות</h2>
        {loadError && (
          <p className="text-[13px] text-danger" role="alert">
            {loadError}
          </p>
        )}
        <ul className="space-y-3">
          {personTasks.map((task) => (
            <li key={task.id}>
              <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                {task.number} · {task.title}
              </Link>
              <div className="text-[12px] text-mist-gray">{formatDateHe(task.updatedAt)}</div>
            </li>
          ))}
          {visits.map((visit) => (
            <li key={visit.id}>
              <Link
                to={`/units/${unit.id}/visits/${visit.id}`}
                className="font-semibold text-signal-blue hover:underline"
              >
                ביקור · {visit.summary}
              </Link>
              <div className="text-[12px] text-mist-gray">{formatDateHe(visit.date)}</div>
            </li>
          ))}
          {personTasks.length === 0 && visits.length === 0 && !loadError && (
            <li className="text-[13px] text-slate-gray">אין פעילות משויכת</li>
          )}
        </ul>
      </Panel>
    </div>
  )
}
