import { Link } from 'react-router-dom'
import { getMember, getUnit } from '@/data/mock'
import { isOverdue, isWaitingOnUser, showsNewReply } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import type { Task } from '@/types'

export function taskReasons(
  task: Task,
  userId: string,
  seenReplyIds?: ReadonlySet<string>,
) {
  const reasons: string[] = []
  if (isOverdue(task)) reasons.push('חורגת')
  if (isWaitingOnUser(task, userId)) reasons.push('ממתינה למענה')
  if (showsNewReply(task, seenReplyIds)) reasons.push('תגובה חדשה')
  if (task.needsAttention) reasons.push('דורש טיפול')
  return reasons
}

export function DecisionRow({
  task,
  userId,
  seenReplyIds,
  actionLabel,
}: {
  task: Task
  userId: string
  seenReplyIds?: ReadonlySet<string>
  actionLabel: string
}) {
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  const reasons = taskReasons(task, userId, seenReplyIds)

  return (
    <Link
      to={`/tasks/${task.id}`}
      className="flex flex-col gap-2 border-b border-hairline px-4 py-3 hover:bg-soft-cyan sm:flex-row sm:items-center sm:justify-between sm:px-5"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap gap-1.5">
          {reasons.map((reason) => (
            <span
              key={reason}
              className="rounded-full bg-gold-wash px-2 py-0.5 text-[11px] font-semibold text-ink-navy"
            >
              {reason}
            </span>
          ))}
        </div>
        <div className="mt-1 text-[15px] font-semibold text-ink-navy">{task.title}</div>
        <div className="mt-0.5 text-[12px] text-slate-gray">
          {task.number}
          {unit ? ` · משפחת ${unit.familyName}` : ''}
          {member ? ` · ${member.name}` : ''}
          {task.dueDate ? ` · יעד ${formatDateHe(task.dueDate)}` : ''}
        </div>
      </div>
      <span className="inline-flex min-h-10 shrink-0 items-center text-[13px] font-semibold text-signal-blue">
        {actionLabel}
      </span>
    </Link>
  )
}
