import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClipboardPlus } from 'lucide-react'
import { fetchUnitExtras } from '@/api/stubs'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { getMember, getUnit, getUser } from '@/data/mock'
import { matamCaseloadTasks, visibleUnits } from '@/lib/access'
import { groupMatamHome } from '@/lib/home-queues'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Task, Visit } from '@/types'

function TaskCard({ task, action }: { task: Task; action: string }) {
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  return (
    <Link to={`/tasks/${task.id}`} className="block border-b border-hairline px-5 py-4 hover:bg-soft-cyan">
      <div className="font-semibold text-ink-navy">{task.title}</div>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-gray">{task.lastActivity}</p>
      <div className="mt-1 text-[12px] text-mist-gray">
        {task.number}
        {unit ? ` · משפחת ${unit.familyName}` : ''}
        {member ? ` · ${member.name}` : ''}
        {task.dueDate ? ` · יעד ${formatDateHe(task.dueDate)}` : ''}
        {task.waitingOnIds.length > 0
          ? ` · ממתינים ל${task.waitingOnIds.map((id) => getUser(id)?.name).filter(Boolean).join(', ')}`
          : ''}
      </div>
      <div className="mt-2 text-[13px] font-semibold text-signal-blue">{action}</div>
    </Link>
  )
}

export function MatamHome() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const navigate = useNavigate()
  const [visits, setVisits] = useState<(Visit & { familyName: string })[]>([])

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const units = useMemo(() => visibleUnits(currentUser), [currentUser])

  useEffect(() => {
    let cancelled = false
    void Promise.all(
      units.map(async (unit) => {
        const extras = await fetchUnitExtras(unit.id, currentUser.id)
        return extras.visits.map((visit) => ({ ...visit, familyName: unit.familyName }))
      }),
    ).then((batches) => {
      if (!cancelled) setVisits(batches.flat())
    })
    return () => {
      cancelled = true
    }
  }, [currentUser.id, units])

  const myTasks = useMemo(() => matamCaseloadTasks(currentUser, tasks), [tasks, currentUser])
  const groups = groupMatamHome(myTasks, currentUser.id, seen)
  const replies = groups.replies.slice(0, 3)
  const treatment = groups.treatment.slice(0, 3)
  const waiting = groups.waiting.slice(0, 4)
  const upcoming = visits
    .filter((visit) => visit.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3)

  return (
    <div className="page-stack min-w-0">
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">היום</h1>
          <p className="page-lede">
            {groups.replies.length} מענים חדשים · {groups.treatment.length} לטיפול · {groups.waiting.length} ממתינות לגורם אחר
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/tasks/new')}>
            <ClipboardPlus className="h-4 w-4" />
            פתיחת משימה חדשה
          </Button>
          <Button variant="outline" onClick={() => navigate('/visits/new')}>
            תיעוד ביקור
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div className="space-y-5">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-5 py-4">
              <h2 className="text-[17px] font-semibold">מענה חדש</h2>
            </div>
            {replies.length === 0 ? (
              <p className="px-5 py-6 text-[14px] text-slate-gray">אין תגובה חדשה שממתינה לך</p>
            ) : (
              replies.map((task) => <TaskCard key={task.id} task={task} action="לקרוא ולהשיב" />)
            )}
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
              <h2 className="text-[17px] font-semibold">משימות הדורשות טיפול</h2>
              <Link to="/tasks" className="text-[13px] font-semibold text-signal-blue hover:underline">כל המשימות</Link>
            </div>
            {treatment.length === 0 ? (
              <p className="px-5 py-6 text-[14px] text-slate-gray">אין משימה שדורשת טיפול כרגע</p>
            ) : (
              treatment.map((task) => <TaskCard key={task.id} task={task} action="לפתוח לטיפול" />)
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-5 py-4">
              <h2 className="text-[17px] font-semibold">ממתינות לגורם אחר</h2>
            </div>
            {waiting.length === 0 ? (
              <p className="px-5 py-6 text-[14px] text-slate-gray">אין משימה שממתינה לגורם אחר</p>
            ) : (
              waiting.map((task) => <TaskCard key={task.id} task={task} action="לבדוק את ההמתנה" />)
            )}
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
              <h2 className="text-[17px] font-semibold">ביקורים קרובים</h2>
              <Link to="/visits" className="text-[13px] font-semibold text-signal-blue hover:underline">כל הביקורים</Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="px-5 py-6 text-[14px] text-slate-gray">אין ביקור מתוכנן</p>
            ) : (
              upcoming.map((visit) => {
                const member = getMember(visit.unitId, visit.memberId)
                return (
                  <Link key={visit.id} to={`/units/${visit.unitId}/visits/${visit.id}`} className="block border-b border-hairline px-5 py-4 hover:bg-soft-cyan">
                    <div className="font-semibold text-signal-blue">
                      {formatDateHe(visit.date)}{visit.timeHe ? ` · ${visit.timeHe}` : ''}
                    </div>
                    <p className="mt-1 text-[13px] text-slate-gray">
                      משפחת {visit.familyName} · {member?.name ?? 'ללא אדם ראשי'}
                    </p>
                    <p className="mt-1 text-[13px]">{visit.summary}</p>
                  </Link>
                )
              })
            )}
          </Panel>

          <Panel>
            <h2 className="mb-3 text-[16px] font-semibold">אנשים ויחידות</h2>
            <ul className="space-y-3">
              {units.map((unit) => (
                <li key={unit.id}>
                  <Link to={`/units/${unit.id}`} className="font-semibold text-signal-blue hover:underline">
                    משפחת {unit.familyName}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {unit.members.map((member) => (
                      <Link key={member.id} to={`/units/${unit.id}/people/${member.id}`} className="text-[13px] text-slate-gray hover:underline">
                        {member.name}
                      </Link>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  )
}
