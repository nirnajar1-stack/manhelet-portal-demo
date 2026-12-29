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

function TaskBlock({ task, action }: { task: Task; action: string }) {
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  return (
    <div className="border-b border-hairline px-5 py-4">
      <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
        {task.title}
      </Link>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-gray">{task.lastActivity}</p>
      <p className="mt-1 text-[12px] text-mist-gray">
        {task.number} · {statusLabel[task.status]}
        {unit ? ` · משפחת ${unit.familyName}` : ''}
        {member ? ` · ${member.name}` : ''}
      </p>
      <Link
        to={`/tasks/${task.id}#task-reply`}
        className="mt-2 inline-flex min-h-10 items-center text-[13px] font-semibold text-ink-navy hover:underline"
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

  const filtered = myTasks.filter((task) => {
    if (unitId !== 'all' && task.unitId !== unitId) return false
    const q = query.trim()
    if (!q) return true
    const unit = getUnit(task.unitId)
    const member = getMember(task.unitId, task.memberId)
    return task.title.includes(q) || task.number.includes(q) || Boolean(unit?.familyName.includes(q)) || Boolean(member?.name.includes(q))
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

      <Panel className="grid gap-3 sm:grid-cols-2">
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
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-5 py-4">
          <h2 className="text-[18px] font-semibold">ממתינות למענה שלי</h2>
        </div>
        {groups.waitingOnMe.length === 0 ? (
          <p className="px-5 py-6 text-[14px] text-slate-gray">אין משימה שממתינה למענה שלך</p>
        ) : (
          groups.waitingOnMe.map((task) => <TaskBlock key={task.id} task={task} action="להשיב עכשיו" />)
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-5 py-4">
            <h2 className="text-[18px] font-semibold">ממתין למענה של גורם אחר</h2>
          </div>
          {groups.waitingOnOthers.length === 0 ? (
            <p className="px-5 py-6 text-[14px] text-slate-gray">אין המתנה לגורם אחר</p>
          ) : (
            groups.waitingOnOthers.map((task) => <TaskBlock key={task.id} task={task} action="לפתוח את המשימה" />)
          )}
        </Panel>
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-5 py-4">
            <h2 className="text-[18px] font-semibold">משימות נוספות שאני מעורב בהן</h2>
          </div>
          {groups.involved.length === 0 ? (
            <p className="px-5 py-6 text-[14px] text-slate-gray">אין משימות נוספות</p>
          ) : (
            groups.involved.map((task) => <TaskBlock key={task.id} task={task} action="לפתוח את המשימה" />)
          )}
        </Panel>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-5 py-4">
          <h2 className="text-[18px] font-semibold">העדכונים שהעברתי</h2>
        </div>
        {replies.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-slate-gray">עדיין לא נשמרה תגובה שלך</p>
        ) : (
          replies.map((reply) => {
            const task = myTasks.find((item) => item.id === reply.taskId)
            return (
              <div key={reply.id} className="border-b border-hairline px-5 py-4">
                <Link to={`/tasks/${reply.taskId}`} className="font-semibold text-signal-blue hover:underline">
                  {task?.title ?? reply.taskId}
                </Link>
                <p className="mt-1 text-[14px]">{reply.body}</p>
                <p className="text-[12px] text-mist-gray">{formatDateHe(reply.createdAt)}</p>
              </div>
            )
          })
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-5 py-4">
            <h2 className="text-[18px] font-semibold">היחידות שלי</h2>
          </div>
          {relatedUnits.map((unit) => (
            <Link key={unit.id} to={`/units/${unit.id}`} className="flex min-h-12 items-center justify-between border-b border-hairline px-5 py-3 hover:bg-soft-cyan">
              <span className="font-semibold">משפחת {unit.familyName}</span>
              <span className="text-[12px] text-slate-gray">{unit.region}</span>
            </Link>
          ))}
        </Panel>
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-5 py-4">
            <h2 className="text-[18px] font-semibold">האנשים ביחידות שלי</h2>
          </div>
          {people.map(({ unit, member }) => (
            <Link key={member.id} to={`/units/${unit.id}/people/${member.id}`} className="flex min-h-12 items-center justify-between border-b border-hairline px-5 py-3 hover:bg-soft-cyan">
              <span className="font-semibold">{member.name}</span>
              <span className="text-[12px] text-slate-gray">משפחת {unit.familyName}</span>
            </Link>
          ))}
        </Panel>
      </div>
    </div>
  )
}
