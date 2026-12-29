import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { getMember, getUnit, getUser, statusLabel } from '@/data/mock'
import { matamCaseloadTasks, visibleTasks } from '@/lib/access'
import { isOverdue, isTerminalTask, isWaitingOnUser, showsNewReply } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

type ExceptionType = 'all' | 'overdue' | 'waiting' | 'reply'

function reasonsOf(task: Task, userId: string, seen: Set<string>) {
  const reasons: string[] = []
  if (isOverdue(task)) reasons.push('חריגה מיעד')
  if (task.waitingOnIds.length > 0) reasons.push('ממתינה לגורם')
  if (showsNewReply(task, seen)) reasons.push('תגובה חדשה')
  if (isWaitingOnUser(task, userId)) reasons.push('ממתינה לי')
  return reasons
}

function nextAction(task: Task, userId: string, seen: Set<string>) {
  if (showsNewReply(task, seen)) return 'לקרוא את התגובה ולהשיב'
  if (isWaitingOnUser(task, userId)) return 'להשיב במשימה'
  if (task.waitingOnIds.length > 0) return 'לבדוק את הגורם שממתינים לו'
  if (isOverdue(task)) return 'לטפל במשימה שחרגה מהיעד'
  return 'לפתוח את המשימה'
}

export function FollowUp() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const [unitId, setUnitId] = useState('all')
  const [domain, setDomain] = useState('all')
  const [handlerId, setHandlerId] = useState('all')
  const [exception, setException] = useState<ExceptionType>('all')
  const [tab, setTab] = useState<'watch' | 'proposals'>('watch')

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

  if (currentUser.role === 'molecule') return <Navigate to="/molecule" replace />

  const units = [...new Set(watch.map((task) => task.unitId))]
  const domains = [...new Set(watch.map((task) => task.domain))]
  const handlers = [...new Set(watch.flatMap((task) => [task.ownerId, ...task.waitingOnIds]))]

  const rows = watch.filter((task) => {
    if (unitId !== 'all' && task.unitId !== unitId) return false
    if (domain !== 'all' && task.domain !== domain) return false
    if (handlerId !== 'all' && task.ownerId !== handlerId && !task.waitingOnIds.includes(handlerId)) {
      return false
    }
    if (exception === 'overdue' && !isOverdue(task)) return false
    if (exception === 'waiting' && task.waitingOnIds.length === 0) return false
    if (exception === 'reply' && !showsNewReply(task, seen)) return false
    return true
  })

  const overdueCount = watch.filter((task) => isOverdue(task)).length
  const waitingCount = watch.filter((task) => task.waitingOnIds.length > 0).length
  const replyCount = watch.filter((task) => showsNewReply(task, seen)).length

  const byUnit = units.map((id) => ({
    id,
    name: getUnit(id)?.familyName ?? id,
    count: watch.filter((task) => task.unitId === id).length,
  }))
  const byHandler = handlers.map((id) => ({
    id,
    name: getUser(id)?.name ?? id,
    count: watch.filter((task) => task.ownerId === id || task.waitingOnIds.includes(id)).length,
  }))

  const workload = handlers.map((id) => ({
    id,
    name: getUser(id)?.name ?? id,
    count: mine.filter(
      (task) => !isTerminalTask(task) && (task.ownerId === id || task.waitingOnIds.includes(id)),
    ).length,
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
        <p className="page-lede">חסמים בין יחידות הטיפול, לפי סוג החריגה והגורם המטפל.</p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="תצוגות מעקב">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'watch'}
          onClick={() => setTab('watch')}
          className={`min-h-10 rounded-full px-4 text-[13px] font-semibold ${tab === 'watch' ? 'bg-ink-navy text-paper' : 'bg-pebble text-ink-navy'}`}
        >
          רשימת מעקב
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'proposals'}
          onClick={() => setTab('proposals')}
          className={`min-h-10 rounded-full px-4 text-[13px] font-semibold ${tab === 'proposals' ? 'bg-ink-navy text-paper' : 'bg-pebble text-ink-navy'}`}
        >
          הצעות לבדיקה
        </button>
      </div>

      {tab === 'watch' && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <button type="button" onClick={() => setException('overdue')} className="rounded-xl border border-hairline bg-paper p-4 text-start">
              <div className="text-[12px] text-slate-gray">חריגה מיעד</div>
              <div className="mt-1 text-[28px] font-semibold">{overdueCount}</div>
            </button>
            <button type="button" onClick={() => setException('waiting')} className="rounded-xl border border-hairline bg-paper p-4 text-start">
              <div className="text-[12px] text-slate-gray">ממתינות לגורם</div>
              <div className="mt-1 text-[28px] font-semibold">{waitingCount}</div>
            </button>
            <button type="button" onClick={() => setException('reply')} className="rounded-xl border border-hairline bg-paper p-4 text-start">
              <div className="text-[12px] text-slate-gray">תגובה חדשה</div>
              <div className="mt-1 text-[28px] font-semibold">{replyCount}</div>
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <h2 className="mb-3 text-[15px] font-semibold">לפי יחידה</h2>
              <ul className="space-y-2">
                {byUnit.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="flex w-full items-center justify-between text-[13px]" onClick={() => setUnitId(item.id)}>
                      <span>משפחת {item.name}</span>
                      <span className="font-semibold">{item.count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel>
              <h2 className="mb-3 text-[15px] font-semibold">לפי גורם מטפל</h2>
              <ul className="space-y-2">
                {byHandler.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="flex w-full items-center justify-between text-[13px]" onClick={() => setHandlerId(item.id)}>
                      <span>{item.name}</span>
                      <span className="font-semibold">{item.count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold">יחידה</span>
              <select className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={unitId} onChange={(event) => setUnitId(event.target.value)}>
                <option value="all">כל היחידות</option>
                {units.map((id) => (
                  <option key={id} value={id}>משפחת {getUnit(id)?.familyName}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold">תחום</span>
              <select className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={domain} onChange={(event) => setDomain(event.target.value)}>
                <option value="all">כל התחומים</option>
                {domains.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold">גורם מטפל</span>
              <select className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={handlerId} onChange={(event) => setHandlerId(event.target.value)}>
                <option value="all">כל הגורמים</option>
                {handlers.map((id) => <option key={id} value={id}>{getUser(id)?.name ?? id}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold">סוג חריגה</span>
              <select className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]" value={exception} onChange={(event) => setException(event.target.value as ExceptionType)}>
                <option value="all">כל החריגות</option>
                <option value="overdue">חריגה מיעד</option>
                <option value="waiting">ממתינה לגורם</option>
                <option value="reply">תגובה חדשה</option>
              </select>
            </label>
          </div>

          <Panel className="!p-0 overflow-hidden">
            {rows.length === 0 ? (
              <p className="px-5 py-8 text-center text-[14px] text-slate-gray">אין פריט בחיתוך זה</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-start text-[13px]">
                  <thead className="border-b border-hairline bg-cloud text-[12px] text-slate-gray">
                    <tr>
                      <th className="px-4 py-3 font-semibold">יחידה ואדם</th>
                      <th className="px-4 py-3 font-semibold">תחום</th>
                      <th className="px-4 py-3 font-semibold">גורם</th>
                      <th className="px-4 py-3 font-semibold">סיבה</th>
                      <th className="px-4 py-3 font-semibold">סטטוס</th>
                      <th className="px-4 py-3 font-semibold">פעולה הבאה</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((task) => {
                      const unit = getUnit(task.unitId)
                      const member = getMember(task.unitId, task.memberId)
                      const waiting = task.waitingOnIds.map((id) => getUser(id)?.name).filter(Boolean).join(', ')
                      return (
                        <tr key={task.id} className="border-b border-hairline align-top">
                          <td className="px-4 py-3">
                            <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">{task.title}</Link>
                            <div className="mt-1 text-slate-gray">
                              {unit ? `משפחת ${unit.familyName}` : ''}
                              {member ? ` · ${member.name}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">{task.domain}</td>
                          <td className="px-4 py-3">
                            <div>{getUser(task.ownerId)?.name}</div>
                            <div className="text-slate-gray">{waiting || 'אין המתנה'}</div>
                          </td>
                          <td className="px-4 py-3">{reasonsOf(task, currentUser.id, seen).join(' · ')}</td>
                          <td className="px-4 py-3">
                            <div>{statusLabel[task.status]}</div>
                            <div className="text-slate-gray">{formatDateHe(task.updatedAt)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <Link to={`/tasks/${task.id}`} className="font-semibold text-ink-navy hover:underline">
                              {nextAction(task, currentUser.id, seen)}
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      {tab === 'proposals' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
            <h2 className="mt-1 text-[16px] font-semibold">עומס לפי גורם מטפל</h2>
            <ul className="mt-4 space-y-3">
              {workload.map((item) => (
                <li key={item.id}>
                  <div className="flex justify-between text-[13px]"><span>{item.name}</span><span>{item.count}</span></div>
                  <div className="mt-1 h-3 rounded-full bg-pebble">
                    <div className="h-3 rounded-full bg-ink-navy" style={{ width: `${Math.min(100, item.count * 16)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
            <h2 className="mt-1 text-[16px] font-semibold">התחייבויות משרדי ממשלה</h2>
            <ul className="mt-4 space-y-3">
              {ministry.map((task) => (
                <li key={task.id} className="rounded-lg bg-cloud px-3 py-2">
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">{task.title}</Link>
                  <p className="text-[12px] text-slate-gray">{task.lastActivity}</p>
                </li>
              ))}
              {ministry.length === 0 && <li className="text-[13px] text-slate-gray">אין המתנה לנציג בהיקף זה</li>}
            </ul>
          </Panel>
          <Panel>
            <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
            <h2 className="mt-1 text-[16px] font-semibold">פערים ברצף הטיפול</h2>
            <ul className="mt-4 space-y-3">
              {continuity.map((task) => (
                <li key={task.id} className="rounded-lg border border-hairline px-3 py-2">
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">
                    {getUnit(task.unitId)?.familyName} · {task.title}
                  </Link>
                  <p className="text-[12px] text-slate-gray">חריגה והמתנה לגורם באותה משימה</p>
                </li>
              ))}
              {continuity.length === 0 && <li className="text-[13px] text-slate-gray">אין משימה שחורגת וגם ממתינה לגורם</li>}
            </ul>
          </Panel>
          <Panel>
            <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
            <h2 className="mt-1 text-[16px] font-semibold">משימות עם עדכון ישן</h2>
            <p className="mt-1 text-[12px] text-slate-gray">מוצגות המשימות הפתוחות עם העדכון הישן ביותר. אין כאן כלל יעד חדש.</p>
            <ul className="mt-4 space-y-3">
              {quiet.map((task) => (
                <li key={task.id}>
                  <Link to={`/tasks/${task.id}`} className="font-semibold text-signal-blue hover:underline">{task.title}</Link>
                  <p className="text-[12px] text-slate-gray">עודכן {formatDateHe(task.updatedAt)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  )
}
