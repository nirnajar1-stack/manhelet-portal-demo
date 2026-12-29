/**
 * Task-center queue rules. Counts and lists use the same predicates so a
 * view's number always matches the rows it shows.
 *
 * Statuses stay the prototype set (open, in_progress, waiting, done, closed).
 * "דורש טיפול" and a new reply are indicators, not statuses.
 * Overdue keeps the existing calendar rule: due date before today, and the
 * task is not done or closed. The meaning of the due date is not redefined.
 */
import type { Task, TaskPriority, TaskStatus } from '@/types'

export type TaskView = 'treatment' | 'mine' | 'active' | 'open' | 'waiting' | 'done' | 'all'
export type TaskSortKey = 'urgency' | 'updated' | 'due' | 'priority' | 'created'
export type SortDir = 'asc' | 'desc'

export interface TaskListFilters {
  unitId?: string
  memberId?: string
  domain?: string
  status?: TaskStatus
  priority?: TaskPriority
  waitingOnId?: string
  rehab?: 'rehab' | 'routine'
  updatesOnly?: boolean
  dueFrom?: string
  dueTo?: string
  seenReplyIds?: ReadonlySet<string>
  viewerId?: string
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
}

export function isTerminalTask(task: Task): boolean {
  return task.status === 'done' || task.status === 'closed'
}

export function isOpenWork(task: Task): boolean {
  return task.status === 'open' || task.status === 'in_progress'
}

/** Existing overdue rule. Terminal tasks are never overdue. */
export function isOverdue(task: Task, today = todayIso()): boolean {
  if (!task.dueDate) return false
  if (isTerminalTask(task)) return false
  return task.dueDate < today
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function showsNewReply(
  task: Task,
  seenReplyIds?: ReadonlySet<string>,
): boolean {
  if (!task.hasNewReply) return false
  if (seenReplyIds?.has(task.id)) return false
  return true
}

/**
 * Work queue for "לטיפול". Closed and completed tasks stay out even when a
 * priority or attention flag is still set.
 */
export function needsTreatment(
  task: Task,
  options?: { today?: string; seenReplyIds?: ReadonlySet<string> },
): boolean {
  if (isTerminalTask(task)) return false
  return (
    task.priority === 'urgent' ||
    task.priority === 'high' ||
    task.needsAttention ||
    showsNewReply(task, options?.seenReplyIds) ||
    isOverdue(task, options?.today)
  )
}

export function requiresImmediateAttention(
  task: Task,
  options?: { today?: string; seenReplyIds?: ReadonlySet<string> },
): boolean {
  if (isTerminalTask(task)) return false
  return (
    task.needsAttention ||
    showsNewReply(task, options?.seenReplyIds) ||
    isOverdue(task, options?.today)
  )
}

/** Nav badge: the viewer's own open tasks that need attention or have an unseen reply. */
export function countsAsNavAttention(
  task: Task,
  seenReplyIds?: ReadonlySet<string>,
): boolean {
  if (isTerminalTask(task)) return false
  return task.needsAttention || showsNewReply(task, seenReplyIds)
}

export function isWaitingOnUser(task: Task, userId: string): boolean {
  return !isTerminalTask(task) && task.waitingOnIds.includes(userId)
}

export function taskInView(
  task: Task,
  view: TaskView,
  options?: { today?: string; seenReplyIds?: ReadonlySet<string>; viewerId?: string },
): boolean {
  switch (view) {
    case 'mine':
      return Boolean(options?.viewerId) && isWaitingOnUser(task, options!.viewerId!)
    case 'active':
      return !isTerminalTask(task)
    case 'treatment':
      return needsTreatment(task, options)
    case 'open':
      return isOpenWork(task)
    case 'waiting':
      return task.status === 'waiting'
    case 'done':
      return isTerminalTask(task)
    case 'all':
      return true
  }
}

export function taskMatchesQuery(
  task: Task,
  query: string,
  names: { unit?: string; member?: string } = {},
): boolean {
  const q = query.trim()
  if (!q) return true
  return (
    task.title.includes(q) ||
    task.number.includes(q) ||
    task.description.includes(q) ||
    task.domain.includes(q) ||
    task.subDomain.includes(q) ||
    (names.unit?.includes(q) ?? false) ||
    (names.member?.includes(q) ?? false)
  )
}

export function taskMatchesFilters(
  task: Task,
  filters: TaskListFilters,
): boolean {
  if (filters.unitId && task.unitId !== filters.unitId) return false
  if (filters.memberId && task.memberId !== filters.memberId) return false
  if (filters.domain && task.domain !== filters.domain) return false
  if (filters.status && task.status !== filters.status) return false
  if (filters.priority && task.priority !== filters.priority) return false
  if (filters.waitingOnId && !task.waitingOnIds.includes(filters.waitingOnId)) {
    return false
  }
  if (filters.rehab === 'rehab' && task.activityAffiliation !== 'rehab') {
    return false
  }
  if (filters.rehab === 'routine' && task.activityAffiliation === 'rehab') {
    return false
  }
  if (filters.updatesOnly && !showsNewReply(task, filters.seenReplyIds)) {
    return false
  }
  if (filters.dueFrom) {
    if (!task.dueDate || task.dueDate < filters.dueFrom) return false
  }
  if (filters.dueTo) {
    if (!task.dueDate || task.dueDate > filters.dueTo) return false
  }
  return true
}

/** Display order only: overdue, attention flag, new reply, then priority. */
export function urgencyScore(task: Task, today = todayIso()): number {
  if (isTerminalTask(task)) return 0
  return (
    (isOverdue(task, today) ? 40 : 0) +
    (task.needsAttention ? 20 : 0) +
    (task.hasNewReply ? 10 : 0) +
    PRIORITY_RANK[task.priority] * 3 +
    1
  )
}

export function compareTasks(
  a: Task,
  b: Task,
  key: TaskSortKey,
  dir: SortDir,
): number {
  const sign = dir === 'asc' ? 1 : -1
  if (key === 'urgency') {
    const diff = urgencyScore(a) - urgencyScore(b)
    if (diff !== 0) return diff * sign
    return compareTasks(a, b, 'due', 'asc')
  }
  if (key === 'due') {
    if (!a.dueDate && !b.dueDate) return 0
    if (!a.dueDate) return 1
    if (!b.dueDate) return -1
    return a.dueDate.localeCompare(b.dueDate) * sign
  }
  if (key === 'priority') {
    return (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * sign
  }
  const left = key === 'created' ? a.createdAt : a.updatedAt
  const right = key === 'created' ? b.createdAt : b.updatedAt
  return left.localeCompare(right) * sign
}

export function selectTaskRows(
  tasks: Task[],
  options: {
    view: TaskView
    filters: TaskListFilters
    query: string
    sort: TaskSortKey
    dir: SortDir
    today?: string
    namesOf: (task: Task) => { unit?: string; member?: string }
  },
): Task[] {
  const seen = options.filters.seenReplyIds
  return tasks
    .filter((task) =>
      taskInView(task, options.view, {
        today: options.today,
        seenReplyIds: seen,
        viewerId: options.filters.viewerId,
      }),
    )
    .filter((task) => taskMatchesFilters(task, options.filters))
    .filter((task) => taskMatchesQuery(task, options.query, options.namesOf(task)))
    .sort((a, b) => compareTasks(a, b, options.sort, options.dir))
}

export function countTaskView(
  tasks: Task[],
  view: TaskView,
  options: {
    filters: TaskListFilters
    query: string
    today?: string
    namesOf: (task: Task) => { unit?: string; member?: string }
  },
): number {
  return selectTaskRows(tasks, {
    ...options,
    view,
    sort: 'updated',
    dir: 'desc',
  }).length
}
