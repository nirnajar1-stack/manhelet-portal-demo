import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { fetchMySharedReplies } from '@/api/stubs'
import { TaskList } from '@/components/tasks/TaskList'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { getMember, getUnit, statusLabel } from '@/data/mock'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { isTerminalTask, isWaitingOnUser } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage } from '@/types'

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

  const myTasks = useMemo(
    () => visibleTasks(currentUser, tasks),
    [tasks, currentUser],
  )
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
    return (
      task.title.includes(q) ||
      task.number.includes(q) ||
      Boolean(unit?.familyName.includes(q)) ||
      Boolean(member?.name.includes(q))
    )
  })

  const waitingOnMe = filtered.filter((task) => isWaitingOnUser(task, currentUser.id))
  const otherOpen = filtered.filter(
    (task) => !isTerminalTask(task) && !waitingOnMe.some((item) => item.id === task.id),
  )
  const waitingOnOthers = otherOpen.filter((task) =>
    task.waitingOnIds.some((id) => id !== currentUser.id),
  )
  const people = relatedUnits.flatMap((unit) =>
    unit.members.map((member) => ({ unit, member })),
  )
  const recent = [...myTasks]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">סביבת הנציג</h1>
        <p className="page-lede">
          {currentUser.name.split(' ')[0]} · {currentUser.org}. מה הועבר אליך, על מה להגיב, ומה כבר עדכנת.
        </p>
      </div>

      <Panel className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
          <span className="text-[12px] font-semibold">חיפוש</span>
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="משימה, יחידה או אדם" />
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">יחידה</span>
          <select
            className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
          >
            <option value="all">כל היחידות</option>
            {relatedUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>
                משפחת {unit.familyName}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">תחום</span>
          <select
            className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
          >
            <option value="all">כל התחומים</option>
            {domains.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">סטטוס</span>
          <select
            className="h-10 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">כל הסטטוסים</option>
            {Object.entries(statusLabel).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-4 sm:px-6">
          <h2 className="text-[20px] font-semibold">ממתינות למענה שלי</h2>
          <p className="mt-1 text-[13px] text-slate-gray">
            מענה בערוץ המשותף בלבד. סגירה, יצירת משימה ושינוי סטטוס אינם בתפקיד הנציג.
          </p>
        </div>
        <TaskList tasks={waitingOnMe} empty="אין משימות שממתינות למענה שלך כרגע" />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">משימות נוספות שאני מעורב בהן</h2>
          </div>
          <TaskList tasks={otherOpen} empty="אין משימות נוספות" />
        </Panel>
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">ממתין למענה של גורם אחר</h2>
          </div>
          <TaskList tasks={waitingOnOthers} empty="אין המתנה לגורם אחר במשימות שלך" />
        </Panel>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-4">
          <h2 className="text-[18px] font-semibold">עדכונים ותגובות שהעברתי</h2>
        </div>
        {replies.length === 0 ? (
          <p className="px-4 py-6 text-[13px] text-slate-gray">עדיין לא נשמרה תגובה משותפת שלך.</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {replies.map((reply) => {
              const task = myTasks.find((item) => item.id === reply.taskId)
              return (
                <li key={reply.id} className="px-4 py-3">
                  <Link
                    to={`/tasks/${reply.taskId}`}
                    className="font-semibold text-signal-blue hover:underline"
                  >
                    {task?.title ?? reply.taskId}
                  </Link>
                  <p className="mt-1 text-[14px]">{reply.body}</p>
                  <p className="text-[12px] text-mist-gray">{formatDateHe(reply.createdAt)}</p>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">יחידות טיפול משויכות</h2>
          </div>
          <ul className="divide-y divide-hairline">
            {relatedUnits.map((unit) => (
              <li key={unit.id}>
                <Link
                  to={`/units/${unit.id}`}
                  className="flex min-h-12 items-center justify-between px-4 py-3 hover:bg-soft-cyan"
                >
                  <span className="font-semibold">משפחת {unit.familyName}</span>
                  <span className="text-[12px] text-slate-gray">
                    {myTasks.filter((task) => task.unitId === unit.id && !isTerminalTask(task)).length} פתוחות
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">אנשים ביחידות המשויכות</h2>
          </div>
          <ul className="divide-y divide-hairline">
            {people.map(({ unit, member }) => (
              <li key={member.id}>
                <Link
                  to={`/units/${unit.id}/people/${member.id}`}
                  className="flex min-h-12 items-center justify-between px-4 py-3 hover:bg-soft-cyan"
                >
                  <span className="font-semibold">{member.name}</span>
                  <span className="text-[12px] text-slate-gray">משפחת {unit.familyName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-4">
          <h2 className="text-[18px] font-semibold">פעילות אחרונה</h2>
          <p className="mt-1 text-[13px] text-slate-gray">רק משימות שמותר לך לפתוח.</p>
        </div>
        <ul className="divide-y divide-hairline">
          {recent.map((task) => (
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

      <Panel>
        <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
        <h2 className="mt-1 text-[16px] font-semibold">סיימתי את חלקי</h2>
        <p className="mt-1 text-[13px] text-slate-gray">
          הפעולה ממתינה להכרעה 13. היא אינה משנה סטטוס ואינה סוגרת משימה.
        </p>
        <p className="mt-3 text-[13px] font-semibold text-ink-navy">סיימתי את חלקי</p>
      </Panel>
    </div>
  )
}
