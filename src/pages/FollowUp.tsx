import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { TaskList } from '@/components/tasks/TaskList'
import { Panel } from '@/components/ui/card'
import { matamCaseloadTasks, visibleTasks } from '@/lib/access'
import {
  isOverdue,
  isWaitingOnUser,
  showsNewReply,
} from '@/lib/task-queue'
import { useApp } from '@/state/AppContext'

export function FollowUp() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const mine = useMemo(() => {
    return currentUser.role === 'matam'
      ? matamCaseloadTasks(currentUser, tasks)
      : visibleTasks(currentUser, tasks)
  }, [currentUser, tasks])

  const overdue = mine.filter((task) => isOverdue(task))
  const waitingOnMe = mine.filter((task) => isWaitingOnUser(task, currentUser.id))
  const replies = mine.filter((task) => showsNewReply(task, seen))

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">מעקב</h1>
        <p className="page-lede">
          חריגות, מענה שממתין, ותגובות חדשות — מחושב מהמשימות שכבר בהיקף שלך.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Queue title="חורגות" count={overdue.length} tasks={overdue} empty="אין משימות חורגות" />
        <Queue
          title="ממתינות למענה שלי"
          count={waitingOnMe.length}
          tasks={waitingOnMe}
          empty="אין משימה שממתינה למענה שלך"
        />
        <Queue
          title="תגובות חדשות"
          count={replies.length}
          tasks={replies}
          empty="אין תגובה חדשה"
        />
      </div>

      <Panel>
        <p className="text-[13px] text-slate-gray">
          עומס לפי מטפל, התחייבויות משרד, ומשימות שלא טופלו מעבר לכלל היעד הקיים
          מסומנים כהצעה.
        </p>
        <p className="mt-2 text-[13px] font-semibold text-ink-navy">הצעה, טרם אושר</p>
        <Link to="/tasks" className="mt-3 inline-flex text-[14px] font-semibold text-signal-blue hover:underline">
          לכל המשימות
        </Link>
      </Panel>
    </div>
  )
}

function Queue({
  title,
  count,
  tasks,
  empty,
}: {
  title: string
  count: number
  tasks: Parameters<typeof TaskList>[0]['tasks']
  empty: string
}) {
  return (
    <Panel className="!p-0 overflow-hidden">
      <div className="border-b border-hairline px-4 py-3">
        <h2 className="text-[16px] font-semibold">
          {title}
          <span className="ms-2 tabular-nums text-slate-gray">{count}</span>
        </h2>
      </div>
      <TaskList tasks={tasks.slice(0, 6)} empty={empty} />
    </Panel>
  )
}
