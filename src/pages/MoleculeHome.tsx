import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { TaskList } from '@/components/tasks/TaskList'
import { AssumptionBanner } from '@/components/ui/assumption'
import { Badge } from '@/components/ui/badge'
import { Panel } from '@/components/ui/card'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { isTerminalTask, isWaitingOnUser } from '@/lib/task-queue'
import { cn, formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'

type Mode = 'ops' | 'coord'

export function MoleculeHome() {
  const { currentUser, tasks, refreshTasks } = useApp()
  const [mode, setMode] = useState<Mode>('ops')

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const myTasks = useMemo(
    () => visibleTasks(currentUser, tasks),
    [tasks, currentUser],
  )

  const relatedUnits = useMemo(
    () => visibleUnits(currentUser),
    [currentUser],
  )

  if (currentUser.role === 'family') {
    return <Navigate to="/families" replace />
  }
  if (currentUser.role !== 'molecule') {
    return <Navigate to="/" replace />
  }

  const waitingOnMe = myTasks.filter((t) =>
    isWaitingOnUser(t, currentUser.id),
  )
  const open = myTasks.filter((t) => !isTerminalTask(t))
  const blockers = myTasks.filter(
    (t) => !isTerminalTask(t) && (t.needsAttention || t.status === 'waiting'),
  )

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">סביבת מולקולה</h1>
        <p className="page-lede">
          שלום {currentUser.name.split(' ')[0]} · {currentUser.org} — טיפול שוטף
          ותכלול באותה סביבה.
        </p>
      </div>

      <AssumptionBanner className="hidden sm:flex">
        מולקולה אינה משנה סטטוס ואינה סוגרת משימות; אין גישה להודעות פנימיות גם
        בתצוגת «הכול».
      </AssumptionBanner>

      <div
        className="inline-flex w-full rounded-md border border-hairline bg-paper p-1 sm:w-auto"
        role="tablist"
        aria-label="מצב עבודה"
      >
        {(
          [
            { id: 'ops', label: 'טיפול שוטף' },
            { id: 'coord', label: 'תכלול ומעקב' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            className={cn(
              'min-h-11 flex-1 rounded-[8px] px-4 py-2 text-[14px] font-semibold sm:min-h-0 sm:flex-none',
              mode === m.id
                ? 'bg-dusk-blue text-ink-navy'
                : 'text-slate-gray hover:bg-soft-cyan',
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        <Metric label="ממתינות לי" value={waitingOnMe.length} />
        <Metric label="פתוחות אצלי" value={open.length} />
        <Metric label="יחידות קשורות" value={relatedUnits.length} />
      </div>

      {mode === 'ops' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-4 sm:px-6">
              <h2 className="text-[20px] font-semibold">ממתינות למענה שלי</h2>
              <p className="mt-1 text-[13px] text-slate-gray">
                משימות שבהן אני הגורם הממתין. מענה בערוץ המשותף בלבד.
              </p>
            </div>
            <TaskList
              tasks={waitingOnMe}
              empty="אין משימות שממתינות למענה שלך כרגע"
            />
          </Panel>
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-4 sm:px-6">
              <h2 className="text-[20px] font-semibold">משימות אחרות שאני מעורב בהן</h2>
            </div>
            <TaskList
              tasks={open.filter((task) => !waitingOnMe.some((item) => item.id === task.id))}
              empty="אין משימות נוספות"
            />
            <div className="border-t border-hairline px-4 py-3">
              <Link
                to="/tasks"
                className="text-[14px] font-semibold text-signal-blue hover:underline"
              >
                לכל המשימות
              </Link>
            </div>
          </Panel>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-4">
              <h2 className="text-[18px] font-semibold">חסמים ומעקב</h2>
            </div>
            <ul className="divide-y divide-hairline">
              {blockers.map((t) => (
                <li key={t.id}>
                  <Link
                    to={`/tasks/${t.id}`}
                    className="block px-4 py-3 hover:bg-pebble/70"
                  >
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="muted">{t.number}</Badge>
                      <Badge tone="warning">{t.domain}</Badge>
                      {t.needsAttention && (
                        <Badge tone="danger">דורש טיפול</Badge>
                      )}
                    </div>
                    <div className="mt-1 font-semibold">{t.title}</div>
                    <div className="text-[12px] text-mist-gray">
                      {formatRelativeHe(t.updatedAt)}
                    </div>
                  </Link>
                </li>
              ))}
              {blockers.length === 0 && (
                <li className="px-4 py-8 text-center text-[14px] text-slate-gray">
                  אין חסמים פתוחים
                </li>
              )}
            </ul>
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-hairline px-4 py-4">
              <h2 className="text-[18px] font-semibold">יחידות במעקב</h2>
            </div>
            <ul className="divide-y divide-hairline">
              {relatedUnits.map((u) => (
                <li key={u.id}>
                  <Link
                    to={`/units/${u.id}`}
                    className="flex items-center justify-between px-4 py-3 hover:bg-pebble/70"
                  >
                    <span className="font-semibold">משפחת {u.familyName}</span>
                    <span className="text-[12px] text-slate-gray">
                      {
                        myTasks.filter(
                          (task) =>
                            task.unitId === u.id &&
                            task.status !== 'done' &&
                            task.status !== 'closed',
                        ).length
                      }{' '}
                      פתוחות
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-hairline bg-paper px-3 py-3 sm:px-4 sm:py-4">
      <div className="text-[22px] font-bold tabular-nums text-ink-navy sm:text-[28px]">
        {value}
      </div>
      <div className="text-[12px] font-medium text-slate-gray sm:text-[14px]">
        {label}
      </div>
    </div>
  )
}
