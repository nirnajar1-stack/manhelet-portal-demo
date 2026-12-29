import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MemberRehabPanel } from '@/components/rehab/MemberRehabPanel'
import { getGoal, getStage, listGoalsForMember, resolveActorFromPortalUser } from '@/lib/rehab-workflow/store'
import { goalMgmtLabelHe } from '@/types/rehab-workflow'
import { AssumptionBanner } from '@/components/ui/assumption'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { TaskList } from '@/components/tasks/TaskList'
import { fetchUnitExtras } from '@/api/stubs'
import { getUnit, getUser, statusLabel } from '@/data/mock'
import { canCreateTask, canRecordVisit, canViewUnit, visibleTasks } from '@/lib/access'
import { isTerminalTask } from '@/lib/task-queue'
import { formatDateHe, formatRelativeHe, cn } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { DocumentItem, Visit } from '@/types'

type Tab = 'overview' | 'members' | 'tasks' | 'visits' | 'rehab' | 'docs'

const tabs: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'סקירה' },
  { id: 'members', label: 'בני משפחה' },
  { id: 'tasks', label: 'משימות' },
  { id: 'visits', label: 'ביקורים' },
  { id: 'rehab', label: 'תהליך השיקום' },
  { id: 'docs', label: 'מסמכים' },
]

export function UnitCase() {
  const { unitId } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const unit = unitId ? getUnit(unitId) : undefined
  const { tasks, refreshTasks, currentUser } = useApp()
  const navigate = useNavigate()

  const [visits, setVisits] = useState<Visit[]>([])
  const [docs, setDocs] = useState<DocumentItem[]>([])

  const allowed = unitId ? canViewUnit(currentUser, unitId) : false

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  useEffect(() => {
    if (params.get('action') !== 'visit' || !unitId) return
    const next = new URLSearchParams()
    next.set('unitId', unitId)
    const memberId = params.get('memberId')
    const stageId = params.get('rehabStageId')
    const affiliation = params.get('affiliation')
    if (memberId) next.set('memberId', memberId)
    if (stageId) next.set('rehabStageId', stageId)
    if (affiliation) next.set('affiliation', affiliation)
    navigate(`/visits/new?${next.toString()}`, { replace: true })
  }, [params, unitId, navigate])

  useEffect(() => {
    if (!unitId || !allowed) return
    void fetchUnitExtras(unitId, currentUser.id)
      .then((x) => {
        setVisits(x.visits)
        setDocs(x.documents)
      })
      .catch(() => {
        setVisits([])
        setDocs([])
      })
  }, [unitId, allowed, currentUser.id])

  const unitTasks = useMemo(() => {
    if (!unitId) return []
    return visibleTasks(
      currentUser,
      tasks.filter((t) => t.unitId === unitId),
    )
  }, [tasks, unitId, currentUser])

  function setTab(next: Tab) {
    const p = new URLSearchParams(params)
    p.set('tab', next)
    p.delete('action')
    setParams(p)
  }

  if (!unit) {
    return <p className="text-slate-gray">יחידה לא נמצאה</p>
  }

  if (!allowed) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">
          אין הרשאה לצפות ביחידת טיפול זו — אינה בשיוך המשתמש הנוכחי.
        </p>
        <Link to="/units" className="mt-3 inline-flex text-signal-blue hover:underline">
          חזרה לרשימת היחידות
        </Link>
      </Panel>
    )
  }

  const actor = resolveActorFromPortalUser(currentUser)
  const goals = unit.members.flatMap((member) => {
    try {
      return listGoalsForMember(member.id, actor).map((goal) => ({ member, goal }))
    } catch {
      return []
    }
  })
  const recentVisits = [...visits].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const developments = [...unitTasks]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4)

  return (
    <div className="page-stack">
      <div className="text-[12px] text-slate-gray">
        <Link to="/units" className="hover:text-ink-navy">
          יחידות טיפול
        </Link>
        <span className="mx-1">/</span>
        <span>משפחת {unit.familyName}</span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h1 className="page-title">משפחת {unit.familyName}</h1>
            <Badge tone="muted">{unit.region}</Badge>
            {unit.needsAttention && <Badge tone="danger">דורשת התייחסות</Badge>}
          </div>
          <p className="mt-2 max-w-2xl text-[14px] leading-snug text-slate-gray">
            {unit.summary}
          </p>
          <p className="meta-xs-hide mt-1.5 text-[11px] text-mist-gray">
            פעילות אחרונה · {formatRelativeHe(unit.lastActivityAt)}
          </p>
          <p className="mt-1 text-[13px] text-slate-gray">
            מת״ם אחראי: {getUser(unit.matamId)?.name ?? 'לא צוין'}
          </p>
          <p className="mt-1 text-[13px] text-slate-gray">
            שיוך מלווה ליחידה ממתין להכרעה 07.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateTask(currentUser) && (
            <Button
              size="sm"
              className="min-h-11 w-full sm:min-h-0 sm:w-auto"
              onClick={() => navigate(`/tasks/new?unitId=${unit.id}`)}
            >
              משימה חדשה לתיק
            </Button>
          )}
          {canRecordVisit(currentUser) && (
            <Button
              size="sm"
              variant="outline"
              className="min-h-11 w-full sm:min-h-0 sm:w-auto"
              onClick={() => navigate(`/visits/new?unitId=${unit.id}`)}
            >
              תיעוד ביקור
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-0.5 border-b border-hairline pb-px sm:gap-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'min-h-12 border-b-2 px-3 py-3 text-[14px] font-medium sm:min-h-0 sm:px-3.5',
              tab === t.id
                ? 'border-gold text-ink-navy'
                : 'border-transparent text-slate-gray hover:text-ink-navy',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[16px] font-semibold">בני המשפחה</h2>
            </div>
            <ul className="divide-y divide-hairline">
              {unit.members.map((member) => (
                <li key={member.id}>
                  <Link
                    to={`/units/${unit.id}/people/${member.id}`}
                    className="flex min-h-12 items-center justify-between px-4 py-3 hover:bg-soft-cyan"
                  >
                    <span className="font-semibold text-ink-navy">{member.name}</span>
                    <span className="text-[12px] text-slate-gray">{member.relation}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[16px] font-semibold">משימות וגורמי טיפול</h2>
            </div>
            {unitTasks.filter((task) => !isTerminalTask(task)).length === 0 ? (
              <p className="px-4 py-6 text-[13px] text-slate-gray">אין משימה פתוחה ביחידה</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {unitTasks
                  .filter((task) => !isTerminalTask(task))
                  .slice(0, 5)
                  .map((task) => (
                    <li key={task.id} className="px-4 py-3">
                      <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                        {task.title}
                      </Link>
                      <p className="text-[12px] text-slate-gray">
                        {statusLabel[task.status]} · אחראי {getUser(task.ownerId)?.name ?? 'לא צוין'}
                        {task.waitingOnIds[0]
                          ? ` · ממתינים ל${getUser(task.waitingOnIds[0])?.name ?? 'גורם'}`
                          : ''}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[16px] font-semibold">ביקורים אחרונים</h2>
            </div>
            {recentVisits.length === 0 ? (
              <p className="px-4 py-6 text-[13px] text-slate-gray">אין ביקור בתיק</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {recentVisits.map((visit) => (
                  <li key={visit.id}>
                    <Link
                      to={`/units/${unit.id}/visits/${visit.id}`}
                      className="block px-4 py-3 hover:bg-soft-cyan"
                    >
                      <div className="font-semibold text-signal-blue">
                        {formatDateHe(visit.date)} · {visit.visitTypeHe ?? 'ביקור'}
                      </div>
                      <p className="text-[13px] text-slate-gray">{visit.summary}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[16px] font-semibold">תוכניות ומטרות שיקום</h2>
            </div>
            {goals.length === 0 ? (
              <p className="px-4 py-6 text-[13px] text-slate-gray">אין מטרת שיקום ביחידה</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {goals.slice(0, 5).map(({ member, goal }) => (
                  <li key={goal.id}>
                    <Link
                      to={`/rehab/goals/${goal.id}`}
                      className="block px-4 py-3 hover:bg-soft-cyan"
                    >
                      <div className="font-semibold text-signal-blue">{goal.nameHe}</div>
                      <p className="text-[12px] text-slate-gray">
                        {member.name} · {goalMgmtLabelHe[goal.mgmtStatus]}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel className="lg:col-span-2 !p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[16px] font-semibold">התפתחויות אחרונות</h2>
            </div>
            <ul className="divide-y divide-hairline">
              {developments.map((task) => (
                <li key={task.id} className="px-4 py-3">
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                    {task.title}
                  </Link>
                  <p className="text-[12px] text-slate-gray">
                    {task.lastActivity} · {formatDateHe(task.updatedAt)}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {tab === 'members' && (
        <Panel className="!p-0 overflow-hidden">
          <ul className="divide-y divide-hairline">
            {unit.members.map((m) => (
              <li key={m.id}>
                <Link
                  to={`/units/${unit.id}/people/${m.id}`}
                  className="flex min-h-14 flex-col gap-1 px-4 py-4 hover:bg-soft-cyan sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div>
                    <div className="font-semibold text-signal-blue">{m.name}</div>
                    <div className="text-[13px] text-slate-gray">{m.relation}</div>
                  </div>
                  <div className="text-[13px] text-mist-gray">{m.phone ?? '—'}</div>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === 'tasks' && <TaskList tasks={unitTasks} />}

      {tab === 'visits' && (
        <div className="space-y-4">
          {canRecordVisit(currentUser) ? (
            <Link
              to={`/visits/new?unitId=${unit.id}`}
              className="inline-flex min-h-11 items-center rounded-md bg-ink-navy px-4 text-[14px] font-semibold text-paper"
            >
              תיעוד ביקור חדש
            </Link>
          ) : (
            <AssumptionBanner>
              תיעוד ביקור זמין למת״ם. נציג צופה בביקורים שכבר נרשמו.
            </AssumptionBanner>
          )}
          <Panel className="!p-0 overflow-hidden">
            <ul className="divide-y divide-hairline">
              {visits.map((v) => {
                const member = unit.members.find((m) => m.id === v.memberId)
                const primary = v.rehabPrimaryStageId
                  ? getStage(v.rehabPrimaryStageId)
                  : undefined
                const primaryGoal = primary
                  ? getGoal(primary.personalGoalId)
                  : undefined
                return (
                  <li key={v.id} className="px-5 py-4 sm:px-6">
                    <Link
                      to={`/units/${unit.id}/visits/${v.id}`}
                      className="text-[13px] font-semibold text-signal-blue hover:underline"
                    >
                      פתיחת פרטי הביקור
                    </Link>
                    <div className="text-[12px] text-mist-gray">
                      {v.date} · {v.visitedBy}
                      {v.activityAffiliation === 'rehab' ? ' · שיקום' : ''}
                      {member ? ` · ${member.name}` : ''}
                    </div>
                    <p className="mt-1.5 text-[14px]">{v.summary}</p>
                    {primary && primaryGoal && member && (
                      <div className="mt-2.5 rounded-[10px] bg-pebble px-3 py-2.5 text-[12px]">
                        <div className="font-semibold text-ink-navy">{member.name}</div>
                        <div className="text-signal-blue">← {primaryGoal.nameHe}</div>
                        <div className="text-slate-gray">
                          ← {primary.nameHe}
                          {v.rehabSecondaryStageIds?.length
                            ? ` · +${v.rehabSecondaryStageIds.length} שלבים נוספים`
                            : ''}
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
              {visits.length === 0 && (
                <li className="px-4 py-8 text-center text-[14px] text-slate-gray">
                  אין ביקורים מתועדים
                </li>
              )}
            </ul>
          </Panel>
        </div>
      )}

      {tab === 'rehab' && (
        <MemberRehabPanel
          unitId={unit.id}
          members={unit.members}
          initialMemberId={params.get('memberId') ?? undefined}
        />
      )}

      {tab === 'docs' && (
        <Panel className="!p-0 overflow-hidden">
          <ul className="divide-y divide-hairline">
            {docs.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between px-4 py-3 sm:px-6"
              >
                <div>
                  <div className="font-medium">{d.name}</div>
                  <div className="text-[12px] text-mist-gray">{d.kind}</div>
                </div>
                <span className="text-[12px] text-slate-gray">{d.updatedAt}</span>
              </li>
            ))}
            {docs.length === 0 && (
              <li className="px-4 py-8 text-center text-[14px] text-slate-gray">
                אין מסמכים
              </li>
            )}
          </ul>
        </Panel>
      )}
    </div>
  )
}
