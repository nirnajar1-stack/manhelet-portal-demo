import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ChevronLeft,
  ClipboardPlus,
} from 'lucide-react'
import { DecisionRow } from '@/components/tasks/DecisionRow'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { getUnit } from '@/data/mock'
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
} from '@/lib/task-queue'
import { cn } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { TreatmentUnit } from '@/types'

type HomeTab = 'attention' | 'open' | 'waiting' | 'recent' | 'all'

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

export function MatamHome() {
  const { currentUser, tasks, refreshTasks, searchQuery, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const [tab, setTab] = useState<HomeTab>('attention')
  const navigate = useNavigate()

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const myTasks = useMemo(
    () => matamCaseloadTasks(currentUser, tasks),
    [tasks, currentUser],
  )

  const openCount = myTasks.filter(isOpenWork).length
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
    return list
  }, [myTasks, tab, searchQuery, seen])
  const filtered = queue.slice(0, 10)

  const myUnits = visibleUnits(currentUser).sort(
    (a, b) => Number(b.needsAttention) - Number(a.needsAttention),
  )
  const waitingUnits = myUnits.filter((u) => u.needsAttention).slice(0, 3)
  const showLivingStrip = canViewUnit(currentUser, LIVING_UNIT_ID)
  const livingFamilyName = getUnit(LIVING_UNIT_ID)?.familyName ?? ''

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

      {filtered.length === 0 ? (
        <p className="px-4 py-8 text-center text-[14px] text-slate-gray">אין משימה בתצוגה זו</p>
      ) : (
        filtered.map((task) => (
          <DecisionRow
            key={task.id}
            task={task}
            userId={currentUser.id}
            seenReplyIds={seen}
            actionLabel="פתח לטיפול"
          />
        ))
      )}
      {queue.length > filtered.length && (
        <p className="px-4 py-3 text-[12px] text-slate-gray sm:px-5">
          מוצגות {filtered.length} מתוך {queue.length}. שאר הפריטים במרכז
          המשימות.
        </p>
      )}
    </Panel>
  )

  return (
    <div className="page-stack min-w-0 motion-fade-in">
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="page-title">היום</h1>
          <p className="page-lede">
            {attentionCount} לטיפול · {openCount} פתוחות · {currentUser.name.split(' ')[0]}
          </p>
        </div>
        <Button
          size="sm"
          className="min-h-11 w-full sm:w-auto"
          onClick={() => navigate('/tasks/new')}
        >
          <ClipboardPlus className="h-4 w-4" />
          פתיחת משימה חדשה
        </Button>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_288px] xl:items-start xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          {taskQueue}
          <div className="xl:hidden">
            <WaitingUnits
              units={waitingUnits}
              overdueOf={(unitId) =>
                myTasks.filter((task) => task.unitId === unitId && isOverdue(task)).length
              }
            />
          </div>
          {livingStrip}
        </div>
        <aside className="hidden min-w-0 space-y-5 xl:block">
          <WaitingUnits
            units={waitingUnits}
            overdueOf={(unitId) =>
              myTasks.filter((task) => task.unitId === unitId && isOverdue(task)).length
            }
          />
          <div className="rounded-xl border border-hairline bg-paper p-5">
            <h2 className="mb-3 text-[15px] font-semibold">המשך עבודה</h2>
            <ul className="space-y-1">
              <li>
                <Link to="/follow-up" className="flex min-h-10 items-center text-[14px] font-medium text-signal-blue hover:underline">
                  מעקב חריגות ותגובות
                </Link>
              </li>
              <li>
                <Link to="/visits" className="flex min-h-10 items-center text-[14px] font-medium text-signal-blue hover:underline">
                  ביקורים ביחידות שלי
                </Link>
              </li>
              <li>
                <Link to="/units?intent=visit" className="flex min-h-10 items-center text-[14px] font-medium text-signal-blue hover:underline">
                  תיעוד ביקור
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
