import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { fetchChatter, fetchUnitExtras } from '@/api/stubs'
import { getUnit, getUser, programs, statusLabel } from '@/data/mock'
import { canCreateTask, canRecordVisit, canViewUnit, visibleTasks } from '@/lib/access'
import {
  canViewObservation,
  getRehabState,
  getStagesForGoal,
  goalProgress,
  listGoalsForMember,
  resolveActorFromPortalUser,
} from '@/lib/rehab-workflow/store'
import { goalMgmtLabelHe, stageStatusLabelHe } from '@/types/rehab-workflow'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage, Visit } from '@/types'

type Tab = 'snapshot' | 'tasks' | 'visits' | 'rehab' | 'benefits' | 'activity'

const tabs: { id: Tab; label: string }[] = [
  { id: 'snapshot', label: 'תמונת מצב' },
  { id: 'tasks', label: 'משימות' },
  { id: 'visits', label: 'ביקורים' },
  { id: 'rehab', label: 'שיקום' },
  { id: 'benefits', label: 'זכאויות והטבות' },
  { id: 'activity', label: 'פעילות' },
]

export function PersonFile() {
  const { unitId, memberId } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'snapshot'
  const { currentUser, tasks, refreshTasks } = useApp()
  const unit = unitId ? getUnit(unitId) : undefined
  const member = unit?.members.find((item) => item.id === memberId)
  const allowed = Boolean(unitId && canViewUnit(currentUser, unitId))
  const [visits, setVisits] = useState<Visit[]>([])
  const [messages, setMessages] = useState<ChatterMessage[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const personTasks = useMemo(() => {
    if (!unitId || !memberId) return []
    return visibleTasks(
      currentUser,
      tasks.filter((task) => task.unitId === unitId && task.memberId === memberId),
    )
  }, [tasks, unitId, memberId, currentUser])

  useEffect(() => {
    if (!unitId || !allowed || !memberId) return
    let cancelled = false
    void (async () => {
      try {
        const extras = await fetchUnitExtras(unitId, currentUser.id)
        const personVisits = extras.visits
          .filter(
            (visit) =>
              visit.memberId === memberId ||
              visit.participantMemberIds?.includes(memberId),
          )
          .sort((a, b) => b.date.localeCompare(a.date))
        const chatter = (
          await Promise.all(personTasks.map((task) => fetchChatter(task.id, currentUser.id)))
        ).flat()
        if (cancelled) return
        setVisits(personVisits)
        setMessages(chatter)
        setLoadError(null)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'טעינת התיק נכשלה')
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [unitId, memberId, allowed, currentUser.id, personTasks])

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
  const openTasks = personTasks.filter((task) => task.status !== 'done' && task.status !== 'closed')
  const lastVisit = visits.find((visit) => visit.status !== 'planned') ?? visits[0]
  const actor = resolveActorFromPortalUser(currentUser)
  const observations = getRehabState()
    .observations.filter((observation) => {
      const stage = getRehabState().stages.find((item) => item.id === observation.personalStageId)
      const goal = stage ? goals.find((item) => item.id === stage.personalGoalId) : undefined
      return Boolean(goal && canViewObservation(actor, observation))
    })
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt))

  const personalPrograms = programs.flatMap((program) => {
    const participant = program.participants?.find((item) => item.memberId === member.id)
    if (!participant) return []
    return [{ program, participant }]
  })
  const unitPrograms = programs.flatMap((program) => {
    const unitStatus = program.unitStatuses?.find((item) => item.unitId === unit.id)
    if (!unitStatus) return []
    return [{ program, unitStatus }]
  })
  const benefitPrograms = programs.filter((program) => program.kind === 'benefit')

  const timeline = [
    ...personTasks.map((task) => ({
      id: `task-${task.id}`,
      at: task.updatedAt,
      href: `/tasks/${task.id}`,
      title: `${task.number} · ${task.title}`,
      detail: statusLabel[task.status],
    })),
    ...visits.map((visit) => ({
      id: `visit-${visit.id}`,
      at: `${visit.date}T${visit.timeHe ?? '00:00'}:00`,
      href: `/units/${unit.id}/visits/${visit.id}`,
      title: `ביקור · ${visit.summary}`,
      detail: visit.visitTypeHe ?? 'ביקור',
    })),
    ...messages.map((message) => ({
      id: `msg-${message.id}`,
      at: message.createdAt,
      href: `/tasks/${message.taskId}`,
      title: message.body,
      detail: getUser(message.authorId)?.name ?? 'עדכון',
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  function setTab(next: Tab) {
    const nextParams = new URLSearchParams(params)
    nextParams.set('tab', next)
    setParams(nextParams)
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

      <Panel>
        <h1 className="page-title">{member.name}</h1>
        <p className="page-lede">
          {member.relation} · משפחת {unit.familyName} · {unit.region}
        </p>
        <dl className="mt-3 grid gap-2 text-[14px] sm:grid-cols-2">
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
              to={`/visits/new?unitId=${unit.id}&memberId=${member.id}`}
              className="inline-flex min-h-11 items-center rounded-md border border-hairline px-3 text-[13px] font-semibold text-ink-navy"
            >
              תיעוד ביקור
            </Link>
          )}
        </div>
      </Panel>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="חלקי תיק האדם">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-10 rounded-full px-3 text-[13px] font-semibold ${
              tab === item.id ? 'bg-ink-navy text-paper' : 'bg-pebble text-ink-navy'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadError && (
        <p className="text-[13px] text-danger" role="alert">
          {loadError}
        </p>
      )}
      {!ready && <p className="text-slate-gray">טוען את תיק האדם…</p>}

      {tab === 'snapshot' && (
        <Panel>
          <h2 className="mb-3 text-[16px] font-semibold">תמונת מצב</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-[12px] text-mist-gray">משימות פתוחות</dt>
              <dd>
                {openTasks[0] ? (
                  <Link className="font-semibold text-signal-blue hover:underline" to={`/tasks/${openTasks[0].id}`}>
                    {openTasks.length} · {openTasks[0].title}
                  </Link>
                ) : (
                  'אין משימה פתוחה'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-mist-gray">ביקור אחרון</dt>
              <dd>
                {lastVisit ? (
                  <Link
                    className="font-semibold text-signal-blue hover:underline"
                    to={`/units/${unit.id}/visits/${lastVisit.id}`}
                  >
                    {formatDateHe(lastVisit.date)}
                  </Link>
                ) : (
                  'אין ביקור בתיק'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-mist-gray">תוכניות שיקום פעילות</dt>
              <dd>
                {goals.filter((goal) => goal.mgmtStatus === 'active').length
                  ? `${goals.filter((goal) => goal.mgmtStatus === 'active').length} מטרות פעילות`
                  : 'אין מטרת שיקום פעילה'}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-mist-gray">פעילות אחרונה</dt>
              <dd>
                {timeline[0] ? (
                  <Link className="font-semibold text-signal-blue hover:underline" to={timeline[0].href}>
                    {timeline[0].title}
                  </Link>
                ) : (
                  'אין פעילות משויכת'
                )}
              </dd>
            </div>
          </dl>
        </Panel>
      )}

      {tab === 'tasks' && (
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-3">
            <h2 className="text-[16px] font-semibold">משימות של {member.name}</h2>
          </div>
          {personTasks.length === 0 ? (
            <p className="px-4 py-6 text-[13px] text-slate-gray">אין משימות גלויות לאדם זה</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {personTasks.map((task) => (
                <li key={task.id} className="px-4 py-3">
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                    {task.number} · {task.title}
                  </Link>
                  <p className="mt-1 text-[12px] text-slate-gray">
                    {statusLabel[task.status]} · אחראי {getUser(task.ownerId)?.name ?? 'לא צוין'}
                    {task.waitingOnIds[0]
                      ? ` · ממתינים ל${getUser(task.waitingOnIds[0])?.name ?? 'גורם'}`
                      : ''}
                  </p>
                  <Link
                    to={`/tasks/${task.id}`}
                    className="mt-1 inline-flex text-[13px] font-semibold text-ink-navy hover:underline"
                  >
                    פעולה הבאה: פתיחת המשימה
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === 'visits' && (
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-3">
            <h2 className="text-[16px] font-semibold">ביקורים שבהם השתתף</h2>
          </div>
          {visits.length === 0 ? (
            <p className="px-4 py-6 text-[13px] text-slate-gray">אין ביקור משויך לאדם זה</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {visits.map((visit) => (
                <li key={visit.id}>
                  <Link
                    to={`/units/${unit.id}/visits/${visit.id}`}
                    className="block px-4 py-3 hover:bg-soft-cyan"
                  >
                    <div className="font-semibold text-signal-blue">
                      {formatDateHe(visit.date)}
                      {visit.timeHe ? ` · ${visit.timeHe}` : ''} · {visit.visitTypeHe ?? 'ביקור'}
                    </div>
                    <p className="text-[13px] text-slate-gray">{visit.summary}</p>
                    <p className="text-[12px] text-mist-gray">
                      משתתפים:{' '}
                      {(visit.participantMemberIds ?? [])
                        .map((id) => unit.members.find((item) => item.id === id)?.name)
                        .filter(Boolean)
                        .join(', ') || 'לא נרשמו'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === 'rehab' && (
        <div className="space-y-4">
          {goals.length === 0 ? (
            <Panel>
              <p className="text-[13px] text-slate-gray">אין מטרת שיקום לאדם זה</p>
            </Panel>
          ) : (
            goals.map((goal) => {
              const progress = goalProgress(goal.id)
              const stages = getStagesForGoal(goal.id)
              const linked = personTasks.filter(
                (task) =>
                  task.rehabPrimaryStageId &&
                  stages.some((stage) => stage.id === task.rehabPrimaryStageId),
              )
              return (
                <Panel key={goal.id}>
                  <Link
                    to={`/rehab/goals/${goal.id}`}
                    className="text-[16px] font-semibold text-signal-blue hover:underline"
                  >
                    {goal.nameHe}
                  </Link>
                  <p className="mt-1 text-[13px] text-slate-gray">
                    אחראי {goal.ownerNameHe} · {goalMgmtLabelHe[goal.mgmtStatus]} · התקדמות {progress.pct}%
                  </p>
                  <ul className="mt-3 space-y-1">
                    {stages.map((stage) => (
                      <li key={stage.id}>
                        <Link
                          to={`/rehab/goals/${goal.id}?stage=${stage.id}`}
                          className="text-[14px] text-signal-blue hover:underline"
                        >
                          {stage.seq}. {stage.nameHe} · {stageStatusLabelHe[stage.status]}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {linked.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {linked.map((task) => (
                        <li key={task.id}>
                          <Link to={`/tasks/${task.id}`} className="text-[13px] font-semibold text-signal-blue hover:underline">
                            משימה מקושרת · {task.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              )
            })
          )}
          <Panel>
            <h2 className="mb-2 text-[16px] font-semibold">תצפיות</h2>
            {observations.length === 0 ? (
              <p className="text-[13px] text-slate-gray">אין תצפית גלויה לאדם זה</p>
            ) : (
              <ul className="space-y-2">
                {observations.slice(0, 6).map((observation) => (
                  <li key={observation.id} className="text-[14px]">
                    {observation.bodyHe}
                    <div className="text-[12px] text-mist-gray">
                      {observation.authorNameHe} · {formatDateHe(observation.observedAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'benefits' && (
        <div className="space-y-4">
          <Panel>
            <h2 className="mb-2 text-[16px] font-semibold">השתתפות אישית</h2>
            <p className="mb-3 text-[12px] text-slate-gray">
              שיוך לפי מזהה אדם בנתוני הדמו. אין כאן קביעת זכאות חדשה.
            </p>
            {personalPrograms.length === 0 ? (
              <p className="text-[13px] text-slate-gray">אין רשומת השתתפות אישית לאדם זה.</p>
            ) : (
              <ul className="space-y-2">
                {personalPrograms.map(({ program, participant }) => (
                  <li key={program.id}>
                    <Link to="/programs" className="font-semibold text-signal-blue hover:underline">
                      {program.title}
                    </Link>
                    <p className="text-[12px] text-slate-gray">
                      השתתפות: {participant.status ?? participant.action ?? 'רשום'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel>
            <h2 className="mb-2 text-[16px] font-semibold">סטטוס היחידה בתוכנית</h2>
            {unitPrograms.length === 0 ? (
              <p className="text-[13px] text-slate-gray">אין סטטוס יחידה בתוכנית.</p>
            ) : (
              <ul className="space-y-2">
                {unitPrograms.map(({ program, unitStatus }) => (
                  <li key={program.id}>
                    <Link to="/programs" className="font-semibold text-signal-blue hover:underline">
                      {program.title}
                    </Link>
                    <p className="text-[12px] text-slate-gray">סטטוס יחידה: {unitStatus.status}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel>
            <h2 className="mb-2 text-[16px] font-semibold">זכאות והטבה שניתנה</h2>
            <p className="text-[13px] text-slate-gray">
              בנתוני הדמו אין רשומת זכאות אישית ואין הטבה שניתנה לאדם זה.
              {benefitPrograms[0] ? ` התוכנית «${benefitPrograms[0].title}» מופיעה בקטלוג בלבד.` : ''}
            </p>
            <Link to="/programs" className="mt-2 inline-flex text-[13px] font-semibold text-signal-blue hover:underline">
              מעבר לתוכניות והטבות
            </Link>
          </Panel>
        </div>
      )}

      {tab === 'activity' && (
        <Panel>
          <h2 className="mb-3 text-[16px] font-semibold">היסטוריית פעילות</h2>
          {timeline.length === 0 ? (
            <p className="text-[13px] text-slate-gray">אין פעילות משויכת</p>
          ) : (
            <ol className="space-y-3">
              {timeline.map((item) => (
                <li key={item.id}>
                  <Link to={item.href} className="font-semibold text-signal-blue hover:underline">
                    {item.title}
                  </Link>
                  <div className="text-[12px] text-mist-gray">
                    {item.detail} · {formatDateHe(item.at)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
    </div>
  )
}
