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
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="page-title">{member.name}</h1>
            <p className="page-lede">
              {member.relation} · משפחת {unit.familyName} · {unit.region}
              {member.phone ? ` · ${member.phone}` : ''}
              {matam ? ` · מת״ם ${matam.name}` : ''}
            </p>
          </div>
        <div className="flex flex-wrap gap-2">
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
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-5 py-4">
              <h2 className="text-[16px] font-semibold">משימות פתוחות</h2>
            </div>
            {openTasks.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-slate-gray">אין משימה פתוחה</p>
            ) : (
              openTasks.slice(0, 4).map((task) => (
                <div key={task.id} className="border-b border-hairline px-5 py-4">
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">{task.title}</Link>
                  <p className="mt-1 text-[12px] text-slate-gray">
                    {statusLabel[task.status]} · אחראי {getUser(task.ownerId)?.name ?? 'לא צוין'}
                  </p>
                  <Link to={`/tasks/${task.id}`} className="mt-1 inline-flex text-[13px] font-semibold text-ink-navy hover:underline">
                    {task.hasNewReply ? 'לקרוא את התגובה' : 'לפתוח את המשימה'}
                  </Link>
                </div>
              ))
            )}
          </Panel>
          <Panel>
            <h2 className="text-[16px] font-semibold">ביקור אחרון</h2>
            {lastVisit ? (
              <Link to={`/units/${unit.id}/visits/${lastVisit.id}`} className="mt-3 block hover:underline">
                <div className="font-semibold text-signal-blue">{formatDateHe(lastVisit.date)} · {lastVisit.visitTypeHe ?? 'ביקור'}</div>
                <p className="mt-1 text-[14px] leading-relaxed text-slate-gray">{lastVisit.summary}</p>
              </Link>
            ) : (
              <p className="mt-3 text-[13px] text-slate-gray">אין ביקור בתיק</p>
            )}
          </Panel>
          <Panel>
            <h2 className="text-[16px] font-semibold">מטרות שיקום</h2>
            {goals.filter((goal) => goal.mgmtStatus === 'active').length === 0 ? (
              <p className="mt-3 text-[13px] text-slate-gray">אין מטרת שיקום פעילה</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {goals.filter((goal) => goal.mgmtStatus === 'active').map((goal) => {
                  const progress = goalProgress(goal.id)
                  return (
                    <li key={goal.id}>
                      <Link to={`/rehab/goals/${goal.id}`} className="font-semibold text-signal-blue hover:underline">{goal.nameHe}</Link>
                      <div className="mt-1 h-2 rounded-full bg-pebble">
                        <div className="h-2 rounded-full bg-ink-navy" style={{ width: `${progress.pct}%` }} />
                      </div>
                      <p className="mt-1 text-[12px] text-slate-gray">{progress.completed} מתוך {progress.total} שלבים</p>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
          <Panel>
            <h2 className="text-[16px] font-semibold">פעילות אחרונה</h2>
            {timeline.length === 0 ? (
              <p className="mt-3 text-[13px] text-slate-gray">אין פעילות משויכת</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {timeline.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <Link to={item.href} className="font-semibold text-signal-blue hover:underline">{item.title}</Link>
                    <div className="text-[12px] text-mist-gray">{formatDateHe(item.at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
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
              בנתונים הקיימים אין רשומת זכאות אישית ואין הטבה שניתנה לאדם זה.
            </p>
          </Panel>
          <Panel>
            <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
            <h2 className="mt-1 text-[16px] font-semibold">המחשת זכאות והטבה</h2>
            <p className="mt-2 text-[13px] text-slate-gray">
              ההמחשה מפרידה בין זכאות, השתתפות והטבה שניתנה. היא אינה נתון מאושר ואינה משנה את התיק.
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-cloud px-4 py-3">
                <dt className="text-[12px] text-slate-gray">זכאות</dt>
                <dd className="mt-1 font-semibold">בבדיקה ליחידה</dd>
              </div>
              <div className="rounded-lg bg-cloud px-4 py-3">
                <dt className="text-[12px] text-slate-gray">השתתפות</dt>
                <dd className="mt-1 font-semibold">טרם נרשמה</dd>
              </div>
              <div className="rounded-lg bg-cloud px-4 py-3">
                <dt className="text-[12px] text-slate-gray">הטבה שניתנה</dt>
                <dd className="mt-1 font-semibold">אין</dd>
              </div>
            </dl>
            {benefitPrograms[0] && (
              <p className="mt-3 text-[13px] text-slate-gray">דוגמה מהקטלוג: {benefitPrograms[0].title}</p>
            )}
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
