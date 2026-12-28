import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ClipboardPlus,
  FileText,
  MessageSquare,
  Phone,
} from 'lucide-react'
import { TaskList } from '@/components/tasks/TaskList'
import { AssumptionBanner } from '@/components/ui/assumption'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { getUnit, orgNews } from '@/data/mock'
import {
  LIVING_GOAL_ID,
  LIVING_UNIT_ID,
  livingStoryBlurbHe,
} from '@/data/living-demo'
import { canViewUnit, matamCaseloadTasks, visibleUnits } from '@/lib/access'
import {
  isOpenWork,
  isOverdue,
  requiresImmediateAttention,
  showsNewReply,
} from '@/lib/task-queue'
import { greetingHe, cn, formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { TreatmentUnit } from '@/types'

type HomeTab = 'attention' | 'open' | 'waiting' | 'recent' | 'all'
type MetricFilter = 'open' | 'overdue' | 'updates' | null

function WaitingUnits({
  units,
  overdueOf,
}: {
  units: TreatmentUnit[]
  overdueOf: (unitId: string) => number
}) {
  if (units.length === 0) return null
  return (
    <div className="rounded-xl border border-hairline bg-danger-soft/50 p-4 sm:p-5">
      <div className="mb-2.5 flex items-center gap-2">
        <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden />
        <h2 className="text-[13px] font-semibold text-ink-navy">
          יחידות הממתינות לך
        </h2>
      </div>
      <ul className="space-y-2.5">
        {units.map((u) => (
          <li key={u.id} className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-medium">
                משפחת {u.familyName}
              </span>
              <Badge tone="danger">דורשת התייחסות</Badge>
            </div>
            <p className="mt-0.5 text-[12px] text-slate-gray">
              {overdueOf(u.id)} משימות חורגות
            </p>
            <Link
              to={`/units/${u.id}`}
              className="mt-1 inline-flex min-h-9 items-center text-[12px] font-semibold text-signal-blue hover:underline"
            >
              מעבר לתיק ›
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function RecentFamilies({ units }: { units: TreatmentUnit[] }) {
  return (
    <div className="rounded-xl border border-hairline bg-paper p-4 sm:p-5">
      <h3 className="section-label mb-3.5">משפחות אחרונות</h3>
      <ul className="space-y-1">
        {units.map((u) => (
          <li key={u.id}>
            <Link
              to={`/units/${u.id}`}
              className="block rounded-[10px] px-2 py-2.5 hover:bg-soft-cyan sm:py-2"
            >
              <div className="text-[14px] font-medium sm:text-[13px]">
                משפחת {u.familyName}
              </div>
              <div className="text-[12px] text-mist-gray">
                {u.region} · {formatRelativeHe(u.lastActivityAt)}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MatamHome() {
  const { currentUser, tasks, refreshTasks, searchQuery, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const [tab, setTab] = useState<HomeTab>('attention')
  const [metric, setMetric] = useState<MetricFilter>(null)
  const navigate = useNavigate()

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const myTasks = useMemo(
    () => matamCaseloadTasks(currentUser, tasks),
    [tasks, currentUser],
  )

  const openCount = myTasks.filter(isOpenWork).length
  const overdueCount = myTasks.filter((t) => isOverdue(t)).length
  const updatesCount = myTasks.filter((t) =>
    showsNewReply(t, seen),
  ).length
  const attentionCount = myTasks.filter((t) =>
    requiresImmediateAttention(t, { seenReplyIds: seen }),
  ).length
  const waitingCount = myTasks.filter((t) => t.status === 'waiting').length

  const tabs: { id: HomeTab; label: string; count?: number }[] = [
    { id: 'attention', label: 'טיפול מיידי', count: attentionCount },
    { id: 'open', label: 'פתוחות', count: openCount },
    {
      id: 'recent',
      label: 'עודכנו לאחרונה',
    },
    { id: 'waiting', label: 'ממתינות', count: waitingCount },
    { id: 'all', label: 'הכל', count: myTasks.length },
  ]

  const queue = useMemo(() => {
    let list = [...myTasks]
    const q = searchQuery.trim()
    if (q) {
      list = list.filter(
        (t) =>
          t.title.includes(q) ||
          t.number.includes(q) ||
          t.description.includes(q),
      )
    }
    if (metric === 'open') {
      list = list.filter(isOpenWork)
    } else if (metric === 'overdue') {
      list = list.filter((t) => isOverdue(t))
    } else if (metric === 'updates') {
      list = list.filter((t) => showsNewReply(t, seen))
    } else {
      switch (tab) {
        case 'attention':
          list = list.filter((t) =>
            requiresImmediateAttention(t, { seenReplyIds: seen }),
          )
          break
        case 'open':
          list = list.filter(isOpenWork)
          break
        case 'waiting':
          list = list.filter((t) => t.status === 'waiting')
          break
        case 'recent':
          list = list
            .slice()
            .sort(
              (a, b) =>
                new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
            )
          break
        default:
          break
      }
    }
    return list
  }, [myTasks, tab, metric, searchQuery, seen])
  const filtered = queue.slice(0, 10)

  const myUnits = visibleUnits(currentUser).sort(
    (a, b) => Number(b.needsAttention) - Number(a.needsAttention),
  )
  const waitingUnits = myUnits.filter((u) => u.needsAttention).slice(0, 3)
  const recentFamilies = myUnits.slice(0, 3)
  const nextEvent = orgNews.find((o) => o.kind === 'event')
  const procedure = orgNews.find((o) => o.kind === 'procedure')
  const showLivingStrip = canViewUnit(currentUser, LIVING_UNIT_ID)
  const livingFamilyName = getUnit(LIVING_UNIT_ID)?.familyName ?? ''

  const metrics = [
    {
      id: 'open' as const,
      label: 'משימות פתוחות',
      value: openCount,
      hint: `מתוך ${myTasks.length}`,
      emphasize: false,
    },
    {
      id: 'overdue' as const,
      label: 'חריגות SLA',
      value: overdueCount,
      hint: 'עיכובים בטיפול',
      emphasize: true,
    },
    {
      id: 'updates' as const,
      label: 'עדכונים חדשים',
      value: updatesCount,
      hint: 'ממולקולות וגורמי מדינה',
      emphasize: false,
    },
  ]

  const livingStrip = showLivingStrip ? (
    <Panel className="min-w-0 border-ink-navy/10 bg-gradient-to-l from-ink-navy/[0.03] via-paper to-gold/12 !px-4 !py-3.5 sm:!px-5 sm:!py-4">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rehab-pulse h-2 w-2 rounded-full bg-gold" aria-hidden />
            <h2 className="text-[15px] font-semibold text-ink-navy">
              תיק חי · משפחת {livingFamilyName}
            </h2>
          </div>
          <p className="mt-1 line-clamp-2 max-w-2xl text-[13px] leading-snug text-slate-gray">
            {livingStoryBlurbHe}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="min-h-10"
            onClick={() => navigate(`/units/${LIVING_UNIT_ID}?tab=rehab`)}
          >
            תיק השיקום
          </Button>
          <Button
            size="sm"
            className="min-h-10"
            onClick={() => navigate(`/rehab/goals/${LIVING_GOAL_ID}`)}
          >
            מסע השלבים
          </Button>
        </div>
      </div>
    </Panel>
  ) : null

  const taskQueue = (
    <Panel className="min-w-0 !p-0 overflow-hidden">
      <div className="flex min-w-0 flex-col gap-2 border-b border-hairline px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
        <h2 className="text-[17px] font-semibold tracking-tight text-ink-navy">
          המשימות ביחידות שלי
        </h2>
        <Link
          to="/tasks"
          className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-signal-blue hover:underline sm:min-h-0"
        >
          למרכז המשימות
          <ChevronLeft className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!metric && (
        <div
          className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto overscroll-x-contain border-b border-hairline px-3 py-2.5 sm:gap-1 sm:px-4 sm:py-2"
          role="tablist"
          aria-label="סינון משימות"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'filter-chip shrink-0 cursor-pointer',
                tab === t.id ? 'filter-chip-active' : 'filter-chip-idle',
              )}
            >
              {t.label}
              {typeof t.count === 'number' ? ` (${t.count})` : null}
            </button>
          ))}
        </div>
      )}

      {metric && (
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3 sm:px-5 sm:py-2.5">
          <span className="text-[12px] text-slate-gray">מסונן לפי מדד אישי</span>
          <button
            type="button"
            className="min-h-10 cursor-pointer text-[13px] font-semibold text-signal-blue hover:underline sm:min-h-8 sm:text-[12px]"
            onClick={() => setMetric(null)}
          >
            נקה סינון
          </button>
        </div>
      )}

      <TaskList tasks={filtered} compact showOpenAction />
      {queue.length > filtered.length && (
        <p className="px-4 py-3 text-[12px] text-slate-gray sm:px-5">
          מוצגות {filtered.length} מתוך {queue.length}. שאר הפריטים במרכז
          המשימות.
        </p>
      )}
    </Panel>
  )

  const metricsBlock = (
    <div className="min-w-0">
      <AssumptionBanner className="mb-3 hidden sm:flex">
        מדדים לפי יחידות טיפול באחריות המת״ם — כל המשימות ביחידות אלו, גם אם
        האחראי הניהולי הוא משתמש אחר.
      </AssumptionBanner>
      <div
        className="kpi-strip grid-cols-1 sm:grid-cols-3"
        role="group"
        aria-label="מדדים אישיים"
      >
        {metrics.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={metric === m.id}
            onClick={() => setMetric((prev) => (prev === m.id ? null : m.id))}
            className={cn(
              'kpi-cell cursor-pointer',
              m.emphasize && m.value > 0 && metric !== m.id && 'bg-gold-wash/40',
            )}
          >
            <span
              className={cn(
                'kpi-value',
                m.emphasize && m.value > 0 && 'text-warning-text',
              )}
            >
              {m.value}
            </span>
            <span className="kpi-label">{m.label}</span>
            <span className="text-[12px] text-mist-gray">{m.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="page-stack min-w-0 motion-fade-in">
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="page-title">
            {greetingHe()}, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="page-lede">
            {attentionCount > 0 ? (
              <>
                <span className="font-medium text-ink-navy">{attentionCount}</span>
                {' '}משימות דורשות טיפול מתוך {openCount} פתוחות ביחידות באחריותך.
              </>
            ) : (
              <>אין משימות דחופות · {openCount} פתוחות.</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="outline"
            size="sm"
            className="min-h-10"
            onClick={() => navigate('/tasks')}
          >
            <CalendarDays className="h-4 w-4" />
            מרכז המשימות
          </Button>
          <Button
            size="sm"
            className="min-h-10"
            onClick={() => navigate('/tasks/new')}
          >
            <ClipboardPlus className="h-4 w-4" />
            פתיחת משימה חדשה
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_288px] xl:items-start xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          {taskQueue}

          <div className="xl:hidden">
            <WaitingUnits
              units={waitingUnits}
              overdueOf={(unitId) =>
                myTasks.filter((task) => task.unitId === unitId && isOverdue(task))
                  .length
              }
            />
          </div>

          {livingStrip}
          {metricsBlock}

          <div className="space-y-5 xl:hidden">
            <RecentFamilies units={recentFamilies} />
            <div className="hidden rounded-xl border border-hairline bg-paper p-5 sm:block">
              <h3 className="section-label mb-3">עדכונים ונהלים</h3>
              <div className="space-y-3">
                {nextEvent && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-signal-blue">
                      <CalendarDays className="h-3 w-3" aria-hidden />
                      {nextEvent.date}
                    </div>
                    <p className="mt-0.5 text-[13px] font-medium leading-snug">
                      {nextEvent.title}
                    </p>
                  </div>
                )}
                {procedure && (
                  <div className="flex items-start gap-2">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-gray" aria-hidden />
                    <div>
                      <p className="text-[13px] font-medium">{procedure.title}</p>
                      <p className="text-[12px] text-mist-gray">PDF · להורדה</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="hidden rounded-xl border border-hairline bg-paper p-5 sm:block">
              <h3 className="section-label mb-3">קיצורי דרך</h3>
              <ul className="space-y-0.5">
                {(
                  [
                    {
                      label: 'תיעוד מפגש / שיחה',
                      icon: Phone,
                      to: '/units?intent=visit',
                    },
                    {
                      label: 'פתיחת משימה ליחידה',
                      icon: ClipboardPlus,
                      to: '/tasks/new',
                    },
                    {
                      label: 'משימות לעדכון',
                      icon: MessageSquare,
                      to: '/tasks',
                    },
                  ] as const
                ).map((a) => (
                  <li key={a.label}>
                    <Link
                      to={a.to}
                      className="flex items-center justify-between gap-2 rounded-[10px] px-2 py-2 text-[13px] font-medium hover:bg-soft-cyan"
                    >
                      <span className="inline-flex items-center gap-2">
                        <a.icon className="h-3.5 w-3.5 text-slate-gray" aria-hidden />
                        {a.label}
                      </span>
                      <ChevronLeft className="h-3.5 w-3.5 text-mist-gray" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <aside className="hidden min-w-0 space-y-5 xl:block">
          <WaitingUnits
            units={waitingUnits}
            overdueOf={(unitId) =>
              myTasks.filter((task) => task.unitId === unitId && isOverdue(task))
                .length
            }
          />
          <RecentFamilies units={recentFamilies} />

          <div className="rounded-xl border border-hairline bg-paper p-5">
            <h3 className="section-label mb-3">קיצורי דרך</h3>
            <ul className="space-y-0.5">
              {(
                [
                  {
                    label: 'תיעוד מפגש / שיחה',
                    icon: Phone,
                    to: '/units?intent=visit',
                  },
                  {
                    label: 'פתיחת משימה ליחידה',
                    icon: ClipboardPlus,
                    to: '/tasks/new',
                  },
                  {
                    label: 'משימות לעדכון',
                    icon: MessageSquare,
                    to: '/tasks',
                  },
                ] as const
              ).map((a) => (
                <li key={a.label}>
                  <Link
                    to={a.to}
                    className="flex items-center justify-between gap-2 rounded-[10px] px-2 py-2 text-[13px] font-medium hover:bg-soft-cyan"
                  >
                    <span className="inline-flex items-center gap-2">
                      <a.icon className="h-3.5 w-3.5 text-slate-gray" aria-hidden />
                      {a.label}
                    </span>
                    <ChevronLeft className="h-3.5 w-3.5 text-mist-gray" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-hairline bg-paper p-5">
            <h3 className="section-label mb-3">עדכונים ונהלים</h3>
            <div className="space-y-3">
              {nextEvent && (
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-signal-blue">
                    <CalendarDays className="h-3 w-3" aria-hidden />
                    {nextEvent.date}
                  </div>
                  <p className="mt-0.5 text-[13px] font-medium leading-snug">
                    {nextEvent.title}
                  </p>
                </div>
              )}
              {procedure && (
                <div className="flex items-start gap-2">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-gray" aria-hidden />
                  <div>
                    <p className="text-[13px] font-medium">{procedure.title}</p>
                    <p className="text-[12px] text-mist-gray">PDF · להורדה</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
