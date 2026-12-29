/**
 * Presentation helpers shared by the work screens. They describe existing
 * fields in plain Hebrew and add no status, rule, or permission.
 */
import { useEffect, useState } from 'react'
import { fetchChatter, fetchUnitExtras } from '@/api/stubs'
import { getMember, getUnit, getUser, priorityLabel } from '@/data/mock'
import {
  canViewObservation,
  getGoal,
  getRehabState,
  getStage,
  getStagesForGoal,
  goalProgress,
  listGoalsForMember,
  resolveActorFromPortalUser,
} from '@/lib/rehab-workflow/store'
import { isOverdue, isTerminalTask, showsNewReply, todayIso, urgencyScore } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import type { ChatterMessage, Task, User, Visit } from '@/types'
import { observationKindLabelHe, type RehabPersonalGoal } from '@/types/rehab-workflow'

export const timeOf = (iso: string) => new Date(iso).getTime()

/** Whole calendar days from today to the given date. */
export function daysFromToday(iso: string, today = todayIso()): number {
  const day = (value: string) => {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((day(iso) - day(today)) / 86400000)
}

export function daysHe(n: number): string {
  if (n === 1) return 'יום אחד'
  if (n === 2) return 'יומיים'
  return `${n} ימים`
}

export function countHe(n: number, one: string, many: string): string {
  return n === 1 ? one : `${n} ${many}`
}

export function dueLabel(task: Task): string {
  if (!task.dueDate) return 'ללא יעד'
  if (isTerminalTask(task)) return formatDateHe(task.dueDate)
  const diff = daysFromToday(task.dueDate)
  if (diff < 0) return `באיחור של ${daysHe(-diff)}`
  if (diff === 0) return 'היום'
  if (diff === 1) return 'מחר'
  if (diff <= 6) return `בעוד ${daysHe(diff)}`
  return formatDateHe(task.dueDate)
}

export function dayLabel(iso: string): string {
  const diff = daysFromToday(iso)
  if (diff === 0) return 'היום'
  if (diff === 1) return 'מחר'
  if (diff === -1) return 'אתמול'
  return formatDateHe(iso)
}

export function handlerLabel(id: string): string {
  const user = getUser(id)
  if (!user) return 'לא צוין'
  return user.role === 'molecule' && user.org ? `${user.name} (${user.org})` : user.name
}

export function subjectLabel(unitId: string, memberId?: string): string {
  const member = getMember(unitId, memberId)
  if (member) return member.name
  const unit = getUnit(unitId)
  return unit ? `משפחת ${unit.familyName}` : ''
}

export interface Reason {
  label: string
  tone: 'danger' | 'warning' | 'info' | 'accent'
}

/** Why a task stands out. Overdue is shown with the due date. */
export function taskReasons(task: Task, viewer: User, seen?: ReadonlySet<string>, showFlag = false): Reason[] {
  if (isTerminalTask(task)) return []
  const reasons: Reason[] = []
  const flagged = task.needsAttention && viewer.role === 'matam'
  if (showsNewReply(task, seen)) reasons.push({ label: 'תגובה חדשה', tone: 'accent' })
  if (task.priority === 'urgent') {
    reasons.push({ label: 'דחופה', tone: 'danger' })
    // Where the flag can be toggled, its current state must stay visible.
    if (showFlag && flagged) reasons.push({ label: 'דורש טיפול', tone: 'danger' })
  } else if (flagged) reasons.push({ label: 'דורש טיפול', tone: 'danger' })
  else if (task.priority === 'high') reasons.push({ label: `עדיפות ${priorityLabel.high}`, tone: 'warning' })
  return reasons
}

/** Who holds the next step, from the viewer's point of view. */
export function holderLabel(task: Task, viewer: User): { text: string; mine: boolean } | null {
  if (isTerminalTask(task)) return null
  if (task.waitingOnIds.includes(viewer.id)) return { text: 'ממתינה למענה שלי', mine: true }
  if (task.waitingOnIds.length > 0) {
    return { text: `ממתינה ל${task.waitingOnIds.map(handlerLabel).join(', ')}`, mine: false }
  }
  if (task.ownerId === viewer.id) return { text: 'בטיפולי', mine: true }
  return { text: `בטיפול ${getUser(task.ownerId)?.name ?? 'גורם אחר'}`, mine: false }
}

export function byUrgency(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      urgencyScore(b) - urgencyScore(a) ||
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
  )
}

export function overdueCount(tasks: Task[]) {
  return tasks.filter((task) => isOverdue(task)).length
}

export function useTaskMessages(tasks: Task[], viewerId: string): ChatterMessage[] {
  const [messages, setMessages] = useState<ChatterMessage[]>([])
  useEffect(() => {
    let cancelled = false
    void Promise.all(tasks.map((task) => fetchChatter(task.id, viewerId))).then((all) => {
      if (!cancelled) setMessages(all.flat().sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt)))
    })
    return () => {
      cancelled = true
    }
  }, [tasks, viewerId])
  return messages
}

export function latestMessage(messages: ChatterMessage[], taskId: string) {
  const own = messages.filter((message) => message.taskId === taskId)
  return own.filter((message) => message.visibility === 'shared').at(-1) ?? own.at(-1)
}

export const visitAt = (visit: Visit) => `${visit.date}T${visit.timeHe ?? '00:00'}:00`
export const isPlanned = (visit: Visit) => visit.status === 'planned'
export const isHeld = (visit: Visit) => !visit.status || visit.status === 'completed'

export const visitStatusLabel: Record<NonNullable<Visit['status']>, string> = {
  planned: 'מתוכנן',
  completed: 'התקיים',
  cancelled: 'בוטל',
  no_show: 'לא התקיים',
}

export function visitPeople(visit: Visit) {
  const ids = [...new Set([...(visit.memberId ? [visit.memberId] : []), ...(visit.participantMemberIds ?? [])])]
  return ids.map((id) => getMember(visit.unitId, id)).filter((m) => m !== undefined)
}

export function splitVisits(visits: Visit[]) {
  const planned = visits.filter(isPlanned).sort((a, b) => visitAt(a).localeCompare(visitAt(b)))
  const past = visits.filter((v) => !isPlanned(v)).sort((a, b) => visitAt(b).localeCompare(visitAt(a)))
  return { planned, past }
}

export function useVisits(unitIds: string[], viewerId: string) {
  const key = unitIds.join(',')
  const [state, setState] = useState<{ visits: Visit[]; ready: boolean; error: string | null }>({
    visits: [],
    ready: false,
    error: null,
  })
  useEffect(() => {
    let cancelled = false
    const ids = key ? key.split(',') : []
    Promise.all(ids.map((id) => fetchUnitExtras(id, viewerId)))
      .then((all) => {
        if (!cancelled) setState({ visits: all.flatMap((x) => x.visits), ready: true, error: null })
      })
      .catch((err: Error) => {
        if (!cancelled) setState({ visits: [], ready: true, error: err.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, viewerId])
  return state
}

export function stageLink(stageId?: string) {
  const stage = stageId ? getStage(stageId) : undefined
  const goal = stage ? getGoal(stage.personalGoalId) : undefined
  if (!stage || !goal) return undefined
  return { stage, goal, href: `/rehab/goals/${goal.id}?stage=${stage.id}` }
}

export function goalsFor(memberId: string, viewer: User): RehabPersonalGoal[] {
  try {
    return listGoalsForMember(memberId, resolveActorFromPortalUser(viewer))
  } catch {
    return []
  }
}

export function goalSummary(goal: RehabPersonalGoal, viewer: User) {
  const actor = resolveActorFromPortalUser(viewer)
  const stages = getStagesForGoal(goal.id)
  const ids = new Set(stages.map((s) => s.id))
  const current = stages.find((s) => s.status === 'in_progress') ?? stages.find((s) => s.status === 'paused')
  const next = stages.find((s) => s.status === 'not_started')
  const observations = getRehabState()
    .observations.filter((o) => ids.has(o.personalStageId) && canViewObservation(actor, o))
    .sort((a, b) => timeOf(b.observedAt) - timeOf(a.observedAt))
  const openIds = new Set(stages.filter((s) => s.status === 'in_progress' || s.status === 'paused').map((s) => s.id))
  const blocker = observations.find((o) => o.kind === 'blocker' && openIds.has(o.personalStageId))
  return {
    goal,
    stages,
    current,
    next,
    observations,
    blocker,
    progress: goalProgress(goal.id),
    href: current ? `/rehab/goals/${goal.id}?stage=${current.id}` : `/rehab/goals/${goal.id}`,
  }
}

export type GoalSummary = ReturnType<typeof goalSummary>

export interface ActivityItem {
  id: string
  at: string
  kind: 'reply' | 'task' | 'visit' | 'rehab'
  label: string
  body?: string
  context: string
  href: string
}

/** One chronological feed. Each event appears once. */
export function buildActivity(input: {
  tasks: Task[]
  messages: ChatterMessage[]
  visits: Visit[]
  goals?: GoalSummary[]
  showPerson?: boolean
}): ActivityItem[] {
  const who = (unitId: string, memberId?: string) =>
    input.showPerson ? ` · ${subjectLabel(unitId, memberId)}` : ''
  const items: ActivityItem[] = []
  for (const task of input.tasks) {
    const context = `${task.title}${who(task.unitId, task.memberId)}`
    const href = `/tasks/${task.id}`
    const own = input.messages.filter((m) => m.taskId === task.id)
    for (const m of own) {
      items.push({
        id: m.id,
        at: m.createdAt,
        kind: 'reply',
        label: `${getUser(m.authorId)?.name ?? 'משתמש'}${m.visibility === 'internal' ? ' · הערה פנימית' : ''}`,
        body: m.body,
        context,
        href,
      })
    }
    if (own.length === 0) {
      items.push({ id: `t-${task.id}`, at: task.createdAt, kind: 'task', label: 'נפתחה משימה', context, href })
    }
  }
  for (const visit of input.visits.filter(isHeld)) {
    items.push({
      id: visit.id,
      at: visitAt(visit),
      kind: 'visit',
      label: `${visit.visitTypeHe ?? 'ביקור'} · ${visit.visitedBy}`,
      body: visit.summary,
      context: input.showPerson ? subjectLabel(visit.unitId, visit.memberId) : 'פרטי הביקור',
      href: `/units/${visit.unitId}/visits/${visit.id}`,
    })
  }
  for (const g of input.goals ?? []) {
    for (const o of g.observations) {
      items.push({
        id: o.id,
        at: o.observedAt,
        kind: 'rehab',
        label: `${observationKindLabelHe[o.kind]} · ${o.authorNameHe}`,
        body: o.bodyHe,
        context: `${g.goal.nameHe}${who(g.goal.portalUnitId, g.goal.portalMemberId)}`,
        href: `/rehab/goals/${g.goal.id}?stage=${o.personalStageId}`,
      })
    }
  }
  return items.sort((a, b) => timeOf(b.at) - timeOf(a.at))
}

/** Who will read a shared reply, apart from the author. */
export function sharedAudience(task: Task, viewer: User): string | undefined {
  const ids = [...new Set([task.ownerId, ...task.participantIds, ...task.waitingOnIds])].filter((id) => id !== viewer.id)
  const names = ids.map(handlerLabel)
  if (viewer.role === 'matam') return names.length ? `${names.join(', ')} ולצוות המת״מים` : 'צוות המת״מים'
  return names.length ? names.join(', ') : undefined
}
