import { useEffect, useMemo } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { TaskList } from '@/components/tasks/TaskList'
import { Panel } from '@/components/ui/card'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { isTerminalTask, isWaitingOnUser } from '@/lib/task-queue'
import { useApp } from '@/state/AppContext'

export function MoleculeHome() {
  const { currentUser, tasks, refreshTasks } = useApp()

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const myTasks = useMemo(
    () => visibleTasks(currentUser, tasks),
    [tasks, currentUser],
  )
  const relatedUnits = useMemo(() => visibleUnits(currentUser), [currentUser])

  if (currentUser.role === 'family') return <Navigate to="/families" replace />
  if (currentUser.role !== 'molecule') return <Navigate to="/" replace />

  const waitingOnMe = myTasks.filter((task) => isWaitingOnUser(task, currentUser.id))
  const otherOpen = myTasks.filter(
    (task) => !isTerminalTask(task) && !waitingOnMe.some((item) => item.id === task.id),
  )

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">היום</h1>
        <p className="page-lede">
          {currentUser.name.split(' ')[0]} · {currentUser.org}. קודם המשימות שממתינות למענה שלך.
        </p>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-4 sm:px-6">
          <h2 className="text-[20px] font-semibold">ממתינות למענה שלי</h2>
          <p className="mt-1 text-[13px] text-slate-gray">
            מענה בערוץ המשותף בלבד. סגירה ושינוי סטטוס אינם בתפקיד הנציג.
          </p>
        </div>
        <TaskList tasks={waitingOnMe} empty="אין משימות שממתינות למענה שלך כרגע" />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">משימות אחרות שאני מעורב בהן</h2>
          </div>
          <TaskList tasks={otherOpen} empty="אין משימות נוספות" />
        </Panel>
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-hairline px-4 py-4">
            <h2 className="text-[18px] font-semibold">יחידות משויכות</h2>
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
      </div>

      <p className="text-[13px] text-slate-gray">
        סיום חלק של הנציג ממתין להכרעה 13.
      </p>
    </div>
  )
}
