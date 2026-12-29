import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, CheckSquare, ChevronLeft, HeartHandshake, MessageCircle, Phone } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { getMember, getUnit, getUser, statusLabel } from '@/data/mock'
import { isOverdue, isTerminalTask } from '@/lib/task-queue'
import { cn, formatDateHe, formatRelativeHe } from '@/lib/utils'
import {
  dayLabel,
  dueLabel,
  holderLabel,
  isPlanned,
  stageLink,
  subjectLabel,
  taskReasons,
  visitPeople,
  type ActivityItem,
  type GoalSummary,
} from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage, Task, Visit } from '@/types'
import { goalMgmtLabelHe } from '@/types/rehab-workflow'

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="מיקום" className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-slate-gray">
      {items.map((item, i) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          {i > 0 && <ChevronLeft className="h-3.5 w-3.5" aria-hidden />}
          {item.to ? (
            <Link to={item.to} className="py-1 text-signal-blue hover:underline">
              {item.label}
            </Link>
          ) : (
            <span>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

export function PageHeader({
  title,
  crumbs,
  badges,
  lede,
  actions,
}: {
  title: string
  crumbs?: { label: string; to?: string }[]
  badges?: ReactNode
  lede?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header>
      {crumbs && <Crumbs items={crumbs} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title">{title}</h1>
            {badges}
          </div>
          {lede && <div className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-slate-gray">{lede}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  )
}

export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">{main}</div>
      <div className="min-w-0 space-y-4">{side}</div>
    </div>
  )
}

export function Section({
  title,
  count,
  hint,
  pending,
  action,
  children,
  padded,
}: {
  title: string
  count?: number
  hint?: string
  pending?: string | false
  action?: ReactNode
  children: ReactNode
  padded?: boolean
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-hairline bg-paper">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">
            {title}
            {count !== undefined && (
              <span className="rounded-full bg-pebble px-2 py-0.5 text-[12px] font-semibold tabular-nums text-ink-navy">
                {count}
              </span>
            )}
          </h2>
          {hint && <p className="mt-1 text-[13px] text-slate-gray">{hint}</p>}
          {pending && <Pending inline>{pending}</Pending>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={padded ? 'px-4 py-4 sm:px-5' : 'divide-y divide-hairline'}>{children}</div>
    </section>
  )
}

export function MoreLink({ to, onClick, children }: { to?: string; onClick?: () => void; children: ReactNode }) {
  const cls = 'inline-flex min-h-8 items-center text-[13px] font-semibold text-signal-blue hover:underline'
  return to ? (
    <Link to={to} className={cls}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-5 text-[14px] text-slate-gray sm:px-5">{children}</p>
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[]
  value: T
  onChange: (id: T) => void
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-x-1 border-b border-hairline">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            '-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-[3px] px-2.5 text-[14px] sm:px-3.5',
            value === tab.id
              ? 'border-gold font-semibold text-ink-navy'
              : 'border-transparent text-slate-gray hover:text-ink-navy',
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className="rounded-full bg-pebble px-1.5 text-[12px] tabular-nums text-ink-navy">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}

export function Reasons({ task, showFlag }: { task: Task; showFlag?: boolean }) {
  const { currentUser, seenReplyIds } = useApp()
  return (
    <>
      {taskReasons(task, currentUser, new Set(seenReplyIds), showFlag).map((reason) => (
        <Badge key={reason.label} tone={reason.tone} className="text-[12px]">
          {reason.label}
        </Badge>
      ))}
    </>
  )
}

export function Due({ task, prefix }: { task: Task; prefix?: boolean }) {
  if (!task.dueDate) return <span className="text-slate-gray">ללא יעד</span>
  return (
    <span
      title={formatDateHe(task.dueDate)}
      className={cn('whitespace-nowrap', isOverdue(task) ? 'font-semibold text-danger' : 'text-slate-gray')}
    >
      {prefix && !isOverdue(task) ? 'יעד: ' : ''}
      {dueLabel(task)}
    </span>
  )
}

export function Holder({ task }: { task: Task }) {
  const { currentUser } = useApp()
  const holder = holderLabel(task, currentUser)
  if (!holder) return <Badge tone="success">{statusLabel[task.status]}</Badge>
  return <span className={holder.mine ? 'font-semibold text-ink-navy' : 'text-slate-gray'}>{holder.text}</span>
}

export function SubjectLinks({ task }: { task: Task }) {
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  return (
    <span className="inline-flex flex-wrap gap-x-2">
      {member && (
        <Link to={`/units/${task.unitId}/people/${member.id}`} className="font-medium text-signal-blue hover:underline">
          {member.name}
        </Link>
      )}
      {unit && (
        <Link to={`/units/${unit.id}`} className="text-signal-blue hover:underline">
          משפחת {unit.familyName}
        </Link>
      )}
    </span>
  )
}

/** Compact task row. The whole row opens the task. */
export function WorkRow({
  task,
  message,
  detail,
  hideSubject,
  hideHolder,
  action,
  href,
}: {
  task: Task
  message?: ChatterMessage
  detail?: ReactNode
  hideSubject?: boolean
  hideHolder?: boolean
  action?: string
  href?: string
}) {
  const { currentUser } = useApp()
  const author = message ? (message.authorId === currentUser.id ? 'אני' : getUser(message.authorId)?.name) : ''
  return (
    <Link
      to={href ?? `/tasks/${task.id}`}
      className="flex items-start gap-3 px-4 py-3.5 hover:bg-soft-cyan sm:items-center sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15px] font-semibold text-ink-navy">{task.title}</span>
          <Reasons task={task} />
        </div>
        {detail ? (
          <div className="mt-1 text-[14px] leading-relaxed text-ink-navy/85">{detail}</div>
        ) : message ? (
          <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-ink-navy/85">
            <span className="font-medium">{author}:</span> {message.body}
            <span className="text-[12px] text-slate-gray"> · {formatRelativeHe(message.createdAt)}</span>
          </p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-slate-gray">
          {!hideSubject && <span className="font-medium text-ink-navy">{subjectLabel(task.unitId, task.memberId)}</span>}
          {!hideHolder && <Holder task={task} />}
          {!isTerminalTask(task) && <Due task={task} prefix />}
          {hideHolder && <span>{task.domain}</span>}
        </div>
      </div>
      {action ? (
        <span className="hidden shrink-0 rounded-[10px] border border-hairline bg-paper px-3 py-1.5 text-[13px] font-semibold text-ink-navy sm:inline-flex">
          {action}
        </span>
      ) : null}
      <ChevronLeft className={cn('mt-1 h-4 w-4 shrink-0 text-slate-gray sm:mt-0', action && 'sm:hidden')} aria-hidden />
    </Link>
  )
}

export function VisitRow({ visit, hidePerson }: { visit: Visit; hidePerson?: boolean }) {
  const people = visitPeople(visit)
  const names = people.map((p) => p.name).join(', ') || subjectLabel(visit.unitId)
  return (
    <Link to={`/units/${visit.unitId}/visits/${visit.id}`} className="block px-4 py-3 hover:bg-soft-cyan sm:px-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[14px] font-semibold">
          {dayLabel(visit.date)}
          {visit.timeHe ? `, ${visit.timeHe}` : ''}
        </span>
        <span className="text-[13px] text-slate-gray">{visit.visitTypeHe ?? 'ביקור'}</span>
        {isPlanned(visit) && <Badge tone="accent">מתוכנן</Badge>}
        {visit.activityAffiliation === 'rehab' && <Badge tone="gold">שיקום</Badge>}
      </div>
      {!hidePerson && <p className="mt-0.5 text-[13px] font-medium text-ink-navy">{names}</p>}
      <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-slate-gray">{visit.summary}</p>
    </Link>
  )
}

export function GoalRow({ summary, showPerson }: { summary: GoalSummary; showPerson?: boolean }) {
  const { goal, current, next, blocker, progress, href } = summary
  return (
    <Link to={href} className="block px-4 py-3.5 hover:bg-soft-cyan sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] font-semibold">{goal.nameHe}</span>
        <span className="text-[13px] text-slate-gray">
          {goal.mgmtStatus !== 'active' ? `${goalMgmtLabelHe[goal.mgmtStatus]} · ` : ''}
          הושלמו {progress.completed} מתוך {progress.total} שלבים
        </span>
      </div>
      {showPerson && (
        <p className="text-[13px] font-medium">{subjectLabel(goal.portalUnitId, goal.portalMemberId)}</p>
      )}
      <div className="mt-2 flex gap-1" aria-hidden>
        {summary.stages.map((stage) => (
          <span
            key={stage.id}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              stage.status === 'completed' || stage.status === 'skipped'
                ? 'bg-success'
                : stage.status === 'in_progress'
                  ? 'bg-gold'
                  : stage.status === 'paused'
                    ? 'bg-danger'
                    : 'bg-hairline',
            )}
          />
        ))}
      </div>
      <p className="mt-2 text-[13px] text-slate-gray">
        {current ? (
          <>
            {current.status === 'paused' ? 'שלב מושהה: ' : 'שלב נוכחי: '}
            <span className="font-medium text-ink-navy">{current.nameHe}</span>
            {current.targetDate ? ` · יעד ${formatDateHe(current.targetDate)}` : ''}
          </>
        ) : next && goal.mgmtStatus === 'active' ? (
          `טרם התחיל. השלב הבא: ${next.nameHe}`
        ) : (
          goalMgmtLabelHe[goal.mgmtStatus]
        )}
      </p>
      {blocker && (
        <p className="mt-2 rounded-md bg-danger-bg px-3 py-2 text-[13px] leading-relaxed text-danger">
          <span className="font-semibold">חסם: </span>
          {blocker.bodyHe}
        </p>
      )}
    </Link>
  )
}

const activityIcon = { reply: MessageCircle, task: CheckSquare, visit: CalendarDays, rehab: HeartHandshake }

export function ActivityFeed({ items, limit = 5 }: { items: ActivityItem[]; limit?: number }) {
  const [all, setAll] = useState(false)
  if (items.length === 0) return <Empty>עדיין אין פעילות מתועדת</Empty>
  return (
    <div>
      <ol className="px-4 py-2 sm:px-5">
        {(all ? items : items.slice(0, limit)).map((item) => {
          const Icon = activityIcon[item.kind]
          return (
            <li key={item.id} className="flex gap-3 py-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pebble text-signal-blue">
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap justify-between gap-x-3 text-[13px]">
                  <span className="font-semibold">{item.label}</span>
                  <span className="text-slate-gray">{formatRelativeHe(item.at)}</span>
                </div>
                {item.body && <p className="mt-0.5 text-[14px] leading-relaxed">{item.body}</p>}
                <Link to={item.href} className="text-[13px] text-signal-blue hover:underline">
                  {item.context}
                </Link>
              </div>
            </li>
          )
        })}
      </ol>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="min-h-11 w-full border-t border-hairline text-[13px] font-semibold text-signal-blue hover:bg-soft-cyan"
        >
          {all ? 'הצגת פחות' : `הצגת כל הפעילות (${items.length})`}
        </button>
      )}
    </div>
  )
}

export function PhoneLink({ phone }: { phone?: string }) {
  if (!phone) return null
  return (
    <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-signal-blue hover:underline">
      <Phone className="h-3.5 w-3.5" aria-hidden />
      <bdi dir="ltr">{phone}</bdi>
    </a>
  )
}

/** Compact marker for a working action or information scope that awaits a business decision. */
export function Pending({ children, inline }: { children: ReactNode; inline?: boolean }) {
  return (
    <p
      className={cn(
        'text-[13px] leading-relaxed text-ink-navy',
        inline ? 'mt-1.5' : 'rounded-lg border border-dashed border-gold bg-warning-bg px-3 py-2',
      )}
    >
      <span className="me-1 inline-flex whitespace-nowrap rounded-md bg-gold px-2 text-[12px] font-semibold">הצעה, טרם אושר</span>{" "}
      {children}
    </p>
  )
}

/** Separate, clearly marked area for capabilities that are not approved. */
export function Proposal({ title, children, note }: { title: string; children?: ReactNode; note?: string }) {
  return (
    <section className="rounded-xl border-2 border-dashed border-gold bg-warning-bg/50 p-4 sm:p-5">
      <span className="inline-flex rounded-md bg-gold px-2 py-0.5 text-[12px] font-semibold text-ink-navy">
        הצעה, טרם אושר
      </span>
      <h2 className="mt-2 text-[16px] font-semibold">{title}</h2>
      {note && <p className="mt-1 text-[13px] leading-relaxed text-slate-gray">{note}</p>}
      {children && <div className="mt-3">{children}</div>}
    </section>
  )
}

export function ProposalAction({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      disabled
      className="inline-flex min-h-9 items-center rounded-[10px] border border-dashed border-warning-text/50 bg-paper px-3 text-[13px] font-medium text-slate-gray"
    >
      {children}
    </button>
  )
}

export function RehabLinks({ primary, secondary = [] }: { primary?: string; secondary?: string[] }) {
  const links = [primary, ...secondary].map((id, i) => ({ link: stageLink(id), main: i === 0 && Boolean(primary) }))
  const shown = links.filter((item) => item.link)
  if (shown.length === 0) return null
  return (
    <ul className="space-y-1.5 text-[13px]">
      {shown.map(({ link, main }) => (
        <li key={link!.stage.id} className="flex items-start gap-2">
          <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-warning-text" aria-hidden />
          <span>
            <Link to={link!.href} className="font-medium text-signal-blue hover:underline">
              {link!.goal.nameHe} · {link!.stage.nameHe}
            </Link>
            <span className="text-slate-gray"> · {main ? 'שלב ראשי' : 'שלב נוסף'}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function StatusBadge({ task }: { task: Task }) {
  const tone = isTerminalTask(task) ? 'success' : task.status === 'waiting' ? 'warning' : 'info'
  return (
    <Badge tone={tone} className="text-[12px]">
      {statusLabel[task.status]}
    </Badge>
  )
}
