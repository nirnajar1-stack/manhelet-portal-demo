import { useEffect, useMemo, useState } from 'react'
import { DecisionRow } from '@/components/tasks/DecisionRow'
import { Panel } from '@/components/ui/card'
import { matamCaseloadTasks, visibleTasks } from '@/lib/access'
import { isOverdue, isWaitingOnUser, showsNewReply } from '@/lib/task-queue'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

type Filter = 'all' | 'overdue' | 'waiting' | 'reply'

export function FollowUp() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const mine = useMemo(() => {
    return currentUser.role === 'matam'
      ? matamCaseloadTasks(currentUser, tasks)
      : visibleTasks(currentUser, tasks)
  }, [currentUser, tasks])

  const rows = useMemo(() => {
    const picked = new Map<string, Task>()
    for (const task of mine) {
      const hit =
        isOverdue(task) ||
        isWaitingOnUser(task, currentUser.id) ||
        showsNewReply(task, seen)
      if (!hit) continue
      if (filter === 'overdue' && !isOverdue(task)) continue
      if (filter === 'waiting' && !isWaitingOnUser(task, currentUser.id)) continue
      if (filter === 'reply' && !showsNewReply(task, seen)) continue
      picked.set(task.id, task)
    }
    return [...picked.values()].sort((a, b) => {
      const rank = (task: Task) =>
        (isOverdue(task) ? 4 : 0) +
        (isWaitingOnUser(task, currentUser.id) ? 2 : 0) +
        (showsNewReply(task, seen) ? 1 : 0)
      return rank(b) - rank(a)
    })
  }, [mine, filter, currentUser.id, seen])

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'הכול' },
    { id: 'overdue', label: 'חורגות' },
    { id: 'waiting', label: 'ממתינות לי' },
    { id: 'reply', label: 'תגובה חדשה' },
  ]

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">מעקב</h1>
        <p className="page-lede">רשימה אחת לחריגה, למענה שממתין, ולתגובה חדשה.</p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto" role="tablist" aria-label="סינון מעקב">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={`min-h-10 shrink-0 rounded-full px-3 text-[13px] font-semibold ${
              filter === item.id ? 'bg-ink-navy text-paper' : 'bg-pebble text-ink-navy'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Panel className="!p-0 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-[14px] text-slate-gray">אין פריט במעקב זה</p>
        ) : (
          rows.map((task) => (
            <DecisionRow
              key={task.id}
              task={task}
              userId={currentUser.id}
              seenReplyIds={seen}
              actionLabel="פתח את המשימה"
            />
          ))
        )}
      </Panel>

      <Panel>
        <h2 className="text-[16px] font-semibold">הצעות שדורשות אישור</h2>
        <ul className="mt-3 space-y-2 text-[14px]">
          <li>עומס לפי מטפל — הצעה, טרם אושר</li>
          <li>התחייבויות ומענה של משרד — הצעה, טרם אושר</li>
          <li>משימות שלא טופלו מעבר לכלל היעד הקיים — הצעה, טרם אושר</li>
        </ul>
      </Panel>
    </div>
  )
}
