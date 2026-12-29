import { isTerminalTask, needsTreatment, showsNewReply } from '@/lib/task-queue'
import type { Task } from '@/types'

export interface MatamHomeGroups {
  replies: Task[]
  treatment: Task[]
  waiting: Task[]
}

/** Home sections stay separate. A waiting task is counted even when it is also overdue. */
export function groupMatamHome(
  tasks: Task[],
  userId: string,
  seenReplyIds?: ReadonlySet<string>,
): MatamHomeGroups {
  const open = tasks.filter((task) => !isTerminalTask(task))
  const replies = open.filter((task) => showsNewReply(task, seenReplyIds))
  const waiting = open.filter(
    (task) =>
      task.waitingOnIds.length > 0 &&
      !task.waitingOnIds.includes(userId) &&
      !replies.some((item) => item.id === task.id),
  )
  const treatment = open.filter(
    (task) =>
      needsTreatment(task, { seenReplyIds }) &&
      !showsNewReply(task, seenReplyIds) &&
      !waiting.some((item) => item.id === task.id),
  )
  return { replies, treatment, waiting }
}

export interface GovHomeGroups {
  waitingOnMe: Task[]
  waitingOnOthers: Task[]
  involved: Task[]
}

/** A government task appears in only one home list. */
export function groupGovHome(tasks: Task[], userId: string): GovHomeGroups {
  const open = tasks.filter((task) => !isTerminalTask(task))
  const waitingOnMe = open.filter((task) => task.waitingOnIds.includes(userId))
  const waitingOnOthers = open.filter(
    (task) =>
      !task.waitingOnIds.includes(userId) &&
      task.waitingOnIds.some((id) => id !== userId),
  )
  const involved = open.filter(
    (task) =>
      !waitingOnMe.some((item) => item.id === task.id) &&
      !waitingOnOthers.some((item) => item.id === task.id),
  )
  return { waitingOnMe, waitingOnOthers, involved }
}
