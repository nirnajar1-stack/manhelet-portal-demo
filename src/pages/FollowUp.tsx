import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { getMember, getUnit, getUser, statusLabel } from '@/data/mock'
import { matamCaseloadTasks, visibleTasks } from '@/lib/access'
import { isOverdue, isTerminalTask, isWaitingOnUser, showsNewReply } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

type ExceptionType = 'all' | 'overdue' | 'waiting' | 'reply'

function reasonOf(task: Task, userId: string, seen: Set<string>) {
  const reasons: string[] = []
  if (isOverdue(task)) reasons.push('חריגה מתאריך היעד')
  if (isWaitingOnUser(task, userId)) reasons.push('ממתינה למענה שלך')
  if (task.waitingOnIds.length > 0 && !isWaitingOnUser(task, userId)) {
    reasons.push('ממתינה לגורם אחר')
  }
  if (showsNewReply(task, seen)) reasons.push('תגובה חדשה')
  return reasons.join(' · ') || 'פתוחה למעקב'
}

export function FollowUp() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const [unitId, setUnitId] = useState('all')
  const [domain, setDomain] = useState('all')
  const [handlerId, setHandlerId] = useState('all')
  const [exception, setException] = useState<ExceptionType>('all')

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const mine = useMemo(() => {
    return currentUser.role === 'matam'
      ? matamCaseloadTasks(currentUser, tasks)
      : visibleTasks(currentUser, tasks)
  }, [currentUser, tasks])

  const watch = useMemo(() => {
    return mine.filter((task) => {
      if (isTerminalTask(task)) return false
      return (
        isOverdue(task) ||
        isWaitingOnUser(task, currentUser.id) ||
        showsNewReply(task, seen) ||
        task.waitingOnIds.length > 0 ||
        task.needsAttention
      )
    })
  }, [mine, currentUser.id, seen])

  const units = [...new Set(watch.map((task) => task.unitId))]
  const domains = [...new Set(watch.map((task) => task.domain))]
  const handlers = [...new Set(watch.flatMap((task) => [task.ownerId, ...task.waitingOnIds]))]

  const rows = watch.filter((task) => {
    if (unitId !== 'all' && task.unitId !== unitId) return false
    if (domain !== 'all' && task.domain !== domain) return false
    if (
      handlerId !== 'all' &&
      task.ownerId !== handlerId &&
      !task.waitingOnIds.includes(handlerId)
    ) {
      return false
    }
    if (exception === 'overdue' && !isOverdue(task)) return false
    if (exception === 'waiting' && task.waitingOnIds.length === 0) return false
    if (exception === 'reply' && !showsNewReply(task, seen)) return false
    return true
  })

  const workload = handlers.map((id) => ({
    id,
    name: getUser(id)?.name ?? id,
    count: mine.filter((task) => !isTerminalTask(task) && (task.ownerId === id || task.waitingOnIds.includes(id))).length,
  }))

  const ministry = mine.filter(
    (task) => !isTerminalTask(task) && task.waitingOnIds.some((id) => getUser(id)?.role === 'molecule'),
  )

  const continuity = watch.filter((task) => task.waitingOnIds.length > 0 && isOverdue(task))

  const quiet = mine
    .filter((task) => !isTerminalTask(task))
    .slice()
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .slice(0, 4)

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">מעקב</h1>
        <p className="page-lede">
          חסמים ופערים בין יחידות. מרכז המשימות נשאר רשימת העבודה; כאן רואים למה פריט עלה למעקב.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">יחידה</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
          >
            <option value="all">כל היחידות</option>
            {units.map((id) => (
              <option key={id} value={id}>
                משפחת {getUnit(id)?.familyName}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">תחום</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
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
          <span className="text-[12px] font-semibold">גורם מטפל</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={handlerId}
            onChange={(event) => setHandlerId(event.target.value)}
          >
            <option value="all">כל הגורמים</option>
            {handlers.map((id) => (
              <option key={id} value={id}>
                {getUser(id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold">סוג חריגה</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={exception}
            onChange={(event) => setException(event.target.value as ExceptionType)}
          >
            <option value="all">כל החריגות</option>
            <option value="overdue">חריגה מתאריך יעד</option>
            <option value="waiting">ממתינה לגורם</option>
            <option value="reply">תגובה חדשה</option>
          </select>
        </label>
      </div>

      <Panel className="!p-0 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-[14px] text-slate-gray">אין פריט בחיתוך זה</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {rows.map((task) => {
              const unit = getUnit(task.unitId)
              const member = getMember(task.unitId, task.memberId)
              const waiting = task.waitingOnIds.map((id) => getUser(id)?.name).filter(Boolean).join(', ')
              return (
                <li key={task.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                        {task.title}
                      </Link>
                      <p className="mt-1 text-[13px] text-slate-gray">
                        {unit ? (
                          <Link to={`/units/${unit.id}`} className="hover:underline">
                            משפחת {unit.familyName}
                          </Link>
                        ) : null}
                        {member ? (
                          <>
                            {' · '}
                            <Link to={`/units/${task.unitId}/people/${member.id}`} className="hover:underline">
                              {member.name}
                            </Link>
                          </>
                        ) : null}
                        {' · '}
                        {task.domain}
                      </p>
                    </div>
                    <Link
                      to={`/tasks/${task.id}`}
                      className="inline-flex min-h-10 items-center text-[13px] font-semibold text-ink-navy hover:underline"
                    >
                      פתיחת המשימה
                    </Link>
                  </div>
                  <dl className="mt-2 grid gap-1 text-[12px] text-slate-gray sm:grid-cols-2">
                    <div>אחראי: {getUser(task.ownerId)?.name ?? 'לא צוין'}</div>
                    <div>ממתינים ל: {waiting || 'אין המתנה פתוחה'}</div>
                    <div>פעילות אחרונה: {task.lastActivity}</div>
                    <div>סיבת מעקב: {reasonOf(task, currentUser.id, seen)}</div>
                    <div>סטטוס: {statusLabel[task.status]}</div>
                    <div>עודכן: {formatDateHe(task.updatedAt)}</div>
                  </dl>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <section className="space-y-3">
        <h2 className="text-[18px] font-semibold">תכולות מוצעות</h2>
        <p className="text-[13px] text-slate-gray">
          ההמחשות משתמשות בנתוני הדמו הקיימים. הן אינן כלל עסקי חדש.
        </p>

        <Panel>
          <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
          <h3 className="mt-1 text-[16px] font-semibold">עומס לפי גורם מטפל</h3>
          <ul className="mt-3 space-y-2">
            {workload.map((item) => (
              <li key={item.id}>
                <div className="flex items-center justify-between text-[13px]">
                  <span>{item.name}</span>
                  <span>{item.count} פריטים פתוחים</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-pebble">
                  <div
                    className="h-2 rounded-full bg-ink-navy"
                    style={{ width: `${Math.min(100, item.count * 18)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
          <h3 className="mt-1 text-[16px] font-semibold">מעקב התחייבויות של משרדי ממשלה</h3>
          {ministry.length === 0 ? (
            <p className="mt-2 text-[13px] text-slate-gray">אין משימה שממתינה לנציג בהיקף זה.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {ministry.map((task) => (
                <li key={task.id}>
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                    {task.title}
                  </Link>
                  <p className="text-[12px] text-slate-gray">
                    ממתינים ל{task.waitingOnIds.map((id) => getUser(id)?.name).filter(Boolean).join(', ')}
                    {' · '}
                    {task.lastActivity}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
          <h3 className="mt-1 text-[16px] font-semibold">פערים ברצף הטיפול</h3>
          {continuity.length === 0 ? (
            <p className="mt-2 text-[13px] text-slate-gray">אין משימה שגם חורגת וגם ממתינה לגורם.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {continuity.map((task) => (
                <li key={task.id}>
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                    {getUnit(task.unitId)?.familyName} · {task.title}
                  </Link>
                  <p className="text-[12px] text-slate-gray">{task.lastActivity}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
          <h3 className="mt-1 text-[16px] font-semibold">משימות ללא פעילות לאורך זמן</h3>
          <p className="mt-1 text-[12px] text-slate-gray">
            הרשימה מציגה את הפריטים הפתוחים עם העדכון הישן ביותר. אין כאן כלל יעד חדש.
          </p>
          <ul className="mt-3 space-y-2">
            {quiet.map((task) => (
              <li key={task.id}>
                <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                  {task.title}
                </Link>
                <p className="text-[12px] text-slate-gray">עודכן {formatDateHe(task.updatedAt)}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </section>
    </div>
  )
}
