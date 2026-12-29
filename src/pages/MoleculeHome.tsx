import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { fetchMySharedReplies } from '@/api/stubs'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { getMember, getUnit, statusLabel } from '@/data/mock'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { groupGovHome } from '@/lib/home-queues'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage, Task } from '@/types'

function TaskRow({ task, action }: { task: Task; action: string }) {
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  return (
    <div className="flex flex-col gap-1 border-b border-hairline px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
          {task.title}
        </Link>
        <p className="text-[13px] text-slate-gray">{task.description}</p>
        <p className="text-[12px] text-mist-gray">
          {task.domain} · {statusLabel[task.status]}
          {unit ? ` · משפחת ${unit.familyName}` : ''}
          {member ? ` · ${member.name}` : ''}
          {task.dueDate ? ` · יעד ${formatDateHe(task.dueDate)}` : ''}
        </p>
      </div>
      <Link
        to={`/tasks/${task.id}#task-reply`}
        className="inline-flex min-h-10 shrink-0 items-center text-[13px] font-semibold text-ink-navy hover:underline"
      >
        {action}
      </Link>
    </div>
  )
}

export function MoleculeHome() {
  const { currentUser, tasks, refreshTasks } = useApp()
  const [query, setQuery] = useState('')
  const [unitId, setUnitId] = useState('all')
  const [domain, setDomain] = useState('all')
  const [status, setStatus] = useState('all')
  const [replies, setReplies] = useState<ChatterMessage[]>([])

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  useEffect(() => {
    if (currentUser.role !== 'molecule') return
    void fetchMySharedReplies(currentUser.id).then(setReplies)
  }, [currentUser.id, currentUser.role, tasks])

  const myTasks = useMemo(() => visibleTasks(currentUser, tasks), [tasks, currentUser])
  const relatedUnits = useMemo(() => visibleUnits(currentUser), [currentUser])

  if (currentUser.role === 'family') return <Navigate to="/families" replace />
  if (currentUser.role !== 'molecule') return <Navigate to="/" replace />

  const domains = [...new Set(myTasks.map((task) => task.domain))]
  const filtered = myTasks.filter((task) => {
    if (unitId !== 'all' && task.unitId !== unitId) return false
    if (domain !== 'all' && task.domain !== domain) return false
    if (status !== 'all' && task.status !== status) return false
    const q = query.trim()
    if (!q) return true
    const unit = getUnit(task.unitId)
    const member = getMember(task.unitId, task.memberId)
    return task.title.includes(q) || task.description.includes(q) || task.number.includes(q) || Boolean(unit?.familyName.includes(q)) || Boolean(member?.name.includes(q))
  })
  const groups = groupGovHome(filtered, currentUser.id)
  const people = relatedUnits.flatMap((unit) => unit.members.map((member) => ({ unit, member })))

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">מה דורש מענה</h1>
        <p className="page-lede">
          {currentUser.name.split(' ')[0]} · {groups.waitingOnMe.length} ממתינות למענה שלך
        </p>
      </div>

      <Panel className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">חיפוש</span>
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="משימה, יחידה או אדם" />
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">יחידה</span>
          <select className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={unitId} onChange={(event) => setUnitId(event.target.value)}>
            <option value="all">כל היחידות</option>
            {relatedUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>משפחת {unit.familyName}</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">תחום</span>
          <select className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={domain} onChange={(event) => setDomain(event.target.value)}>
            <option value="all">כל התחומים</option>
            {domains.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">סטטוס</span>
          <select className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">כל הסטטוסים</option>
            {Object.entries(statusLabel).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.8fr)]">
        <div className="space-y-4">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[17px] font-semibold">ממתינות למענה שלי</h2>
            </div>
            {groups.waitingOnMe.length === 0 ? (
              <p className="px-4 py-5 text-[14px] text-slate-gray">אין משימה שממתינה למענה שלך</p>
            ) : (
              groups.waitingOnMe.map((task) => <TaskRow key={task.id} task={task} action="להשיב עכשיו" />)
            )}
          </Panel>
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[17px] font-semibold">ממתין לגורם אחר, ומשימות נוספות</h2>
            </div>
            {[...groups.waitingOnOthers, ...groups.involved].length === 0 ? (
              <p className="px-4 py-5 text-[14px] text-slate-gray">אין משימות נוספות</p>
            ) : (
              [...groups.waitingOnOthers, ...groups.involved].map((task) => (
                <TaskRow key={task.id} task={task} action="לפתוח את המשימה" />
              ))
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[17px] font-semibold">העדכונים שהעברתי</h2>
            </div>
            {replies.length === 0 ? (
              <p className="px-4 py-5 text-[13px] text-slate-gray">עדיין לא נשמרה תגובה שלך</p>
            ) : (
              replies.map((reply) => {
                const task = myTasks.find((item) => item.id === reply.taskId)
                return (
                  <div key={reply.id} className="border-b border-hairline px-4 py-3">
                    <Link to={`/tasks/${reply.taskId}`} className="font-semibold text-signal-blue hover:underline">
                      {task?.title ?? reply.taskId}
                    </Link>
                    <p className="mt-1 text-[13px]">{reply.body}</p>
                    <p className="text-[12px] text-mist-gray">{formatDateHe(reply.createdAt)}</p>
                  </div>
                )
              })
            )}
          </Panel>
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-3">
              <h2 className="text-[17px] font-semibold">היחידות והאנשים שלי</h2>
            </div>
            {relatedUnits.map((unit) => (
              <div key={unit.id} className="border-b border-hairline px-4 py-3">
                <Link to={`/units/${unit.id}`} className="font-semibold text-signal-blue hover:underline">
                  משפחת {unit.familyName}
                </Link>
                <div className="mt-1 flex flex-wrap gap-x-3">
                  {people.filter((item) => item.unit.id === unit.id).map(({ member }) => (
                    <Link key={member.id} to={`/units/${unit.id}/people/${member.id}`} className="text-[13px] text-slate-gray hover:underline">
                      {member.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </div>
  )
}
