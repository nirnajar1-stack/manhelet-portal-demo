import { Link } from 'react-router-dom'
import { Due, Holder, Reasons } from '@/components/work/WorkUi'
import { isTerminalTask } from '@/lib/task-queue'
import { cn } from '@/lib/utils'
import { subjectLabel } from '@/lib/work-view'
import type { Task } from '@/types'

export function TaskRow({
  task,
  selected,
  onSelect,
}: {
  task: Task
  selected?: boolean
  onSelect?: (task: Task) => void
}) {
  const content = (
    <>
      <span className="block text-[15px] font-semibold leading-snug text-ink-navy">{task.title}</span>
      <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
        <Reasons task={task} />
      </span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-slate-gray">
        <span className="font-medium text-ink-navy">{subjectLabel(task.unitId, task.memberId)}</span>
        <Holder task={task} />
        {!isTerminalTask(task) && <Due task={task} prefix />}
      </span>
    </>
  )
  const cls = cn('block w-full cursor-pointer border-b border-hairline px-4 py-3.5 text-start last:border-b-0 hover:bg-soft-cyan', selected && 'bg-info-wash')
  return onSelect ? (
    <button type="button" onClick={() => onSelect(task)} className={cls}>
      {content}
    </button>
  ) : (
    <Link to={`/tasks/${task.id}`} className={cls}>
      {content}
    </Link>
  )
}
