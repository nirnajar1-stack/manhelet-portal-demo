import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Download,
  Filter,
  Save,
} from 'lucide-react'
import { TaskList } from '@/components/tasks/TaskList'
import { AssumptionBanner } from '@/components/ui/assumption'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/input'
import {
  getMember,
  getUnit,
  getUser,
  priorityLabel,
  statusLabel,
} from '@/data/mock'
import {
  canCreateTask,
  matamCaseloadTasks,
  visibleTasks,
  visibleUnits,
} from '@/lib/access'
import { cn, formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

type ViewTab = 'all' | 'urgent' | 'open' | 'waiting' | 'done'

function isOverdue(task: Task) {
  if (!task.dueDate) return false
  if (task.status === 'done' || task.status === 'closed') return false
  return task.dueDate < new Date().toISOString().slice(0, 10)
}

export function TaskCenter() {
  const {
    tasks,
    refreshTasks,
    searchQuery,
    setSearchQuery,
    currentUser,
    loadChatter,
    addChatter,
    showToast,
  } = useApp()
  const [unitId, setUnitId] = useState('all')
  const [domain, setDomain] = useState('all')
  const [view, setView] = useState<ViewTab>('urgent')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [drawerNote, setDrawerNote] = useState('')
  const [drawerMessages, setDrawerMessages] = useState<
    { id: string; body: string; authorId: string; createdAt: string }[]
  >([])
  const navigate = useNavigate()
  const allowCreate = canCreateTask(currentUser)

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const accessibleTasks = useMemo(() => {
    if (currentUser.role === 'matam') {
      return matamCaseloadTasks(currentUser, tasks)
    }
    return visibleTasks(currentUser, tasks)
  }, [tasks, currentUser])

  const accessibleUnits = useMemo(
    () => visibleUnits(currentUser),
    [currentUser],
  )

  const domains = useMemo(
    () => Array.from(new Set(accessibleTasks.map((t) => t.domain))),
    [accessibleTasks],
  )

  const kpis = useMemo(() => {
    const active = accessibleTasks.filter(
      (t) => t.status !== 'done' && t.status !== 'closed',
    )
    return {
      active: active.length,
      urgent: accessibleTasks.filter(
        (t) =>
          t.priority === 'urgent' ||
          t.priority === 'high' ||
          t.needsAttention ||
          isOverdue(t),
      ).length,
      waiting: accessibleTasks.filter((t) => t.status === 'waiting').length,
      done: accessibleTasks.filter(
        (t) => t.status === 'done' || t.status === 'closed',
      ).length,
    }
  }, [accessibleTasks])

  const filtered = useMemo(() => {
    let list = [...accessibleTasks]
    switch (view) {
      case 'urgent':
        list = list.filter(
          (t) =>
            t.priority === 'urgent' ||
            t.priority === 'high' ||
            t.needsAttention ||
            isOverdue(t),
        )
        break
      case 'open':
        list = list.filter(
          (t) => t.status === 'open' || t.status === 'in_progress',
        )
        break
      case 'waiting':
        list = list.filter((t) => t.status === 'waiting')
        break
      case 'done':
        list = list.filter((t) => t.status === 'done' || t.status === 'closed')
        break
      default:
        break
    }
    if (unitId !== 'all') list = list.filter((t) => t.unitId === unitId)
    if (domain !== 'all') list = list.filter((t) => t.domain === domain)
    if (unreadOnly) list = list.filter((t) => t.hasNewReply)
    const q = searchQuery.trim()
    if (q) {
      list = list.filter(
        (t) =>
          t.title.includes(q) ||
          t.number.includes(q) ||
          getUnit(t.unitId)?.familyName.includes(q),
      )
    }
    return list.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
  }, [
    accessibleTasks,
    view,
    unitId,
    domain,
    searchQuery,
    unreadOnly,
  ])

  const selected = filtered.find((t) => t.id === selectedId) ?? filtered[0]

  useEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id)
  }, [selected, selectedId])

  useEffect(() => {
    if (!selected) {
      setDrawerMessages([])
      return
    }
    void loadChatter(selected.id).then((msgs) =>
      setDrawerMessages(
        msgs.slice(0, 5).map((m) => ({
          id: m.id,
          body: m.body,
          authorId: m.authorId,
          createdAt: m.createdAt,
        })),
      ),
    )
  }, [selected, loadChatter])

  async function postDrawerNote() {
    if (!selected || !drawerNote.trim()) return
    await addChatter(selected.id, drawerNote.trim(), 'shared')
    setDrawerNote('')
    const msgs = await loadChatter(selected.id)
    setDrawerMessages(
      msgs.slice(0, 5).map((m) => ({
        id: m.id,
        body: m.body,
        authorId: m.authorId,
        createdAt: m.createdAt,
      })),
    )
  }

  const viewTabs: { id: ViewTab; label: string; count: number }[] = [
    { id: 'all', label: 'הכל', count: accessibleTasks.length },
    { id: 'urgent', label: 'דחופות', count: kpis.urgent },
    {
      id: 'open',
      label: 'בטיפול',
      count: accessibleTasks.filter(
        (t) => t.status === 'open' || t.status === 'in_progress',
      ).length,
    },
    { id: 'waiting', label: 'ממתינות', count: kpis.waiting },
    { id: 'done', label: 'הושלמו לאחרונה', count: kpis.done },
  ]

  return (
    <div className="page-stack motion-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="page-title">מרכז המשימות והמעקב</h1>
          <p className="page-lede">
            {filtered.length} משימות בתצוגה
            <span className="meta-xs-hide"> · לפי הרשאות שיוך יחידות</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {allowCreate && (
            <Button
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => navigate('/tasks/new')}
            >
              + משימה חדשה
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="hidden sm:inline-flex"
            onClick={() => showToast('ייצוא לאקסל · דמו בלבד')}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            ייצוא לאקסל
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="hidden sm:inline-flex"
            onClick={() => showToast('שמירת תצוגה · אבטיפוס מקומי')}
          >
            <Save className="h-3.5 w-3.5" aria-hidden />
            שמירת תצוגה
          </Button>
        </div>
      </div>

      <AssumptionBanner className="hidden sm:flex">
        תצוגות השורה הן מקור הסינון העיקרי. «דורש טיפול» הוא אינדיקטור נפרד
        מסטטוס עסקי.
      </AssumptionBanner>

      {/* Compact KPI strip — clickable to drive the same view tabs */}
      <div
        className="kpi-strip !grid-cols-2 lg:!grid-cols-4"
        role="group"
        aria-label="סיכום משימות"
      >
        {(
          [
            { id: 'all' as const, value: kpis.active, label: 'סה״כ פעילות' },
            {
              id: 'urgent' as const,
              value: kpis.urgent,
              label: 'דחופות ומיידיות',
              emphasize: true,
            },
            {
              id: 'waiting' as const,
              value: kpis.waiting,
              label: 'ממתינות למשרדים',
            },
            {
              id: 'done' as const,
              value: kpis.done,
              label: 'הושלמו',
              success: true,
            },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={view === m.id}
            onClick={() => setView(m.id)}
            className={cn(
              'kpi-cell cursor-pointer',
              'emphasize' in m &&
                m.emphasize &&
                m.value > 0 &&
                view !== m.id &&
                'bg-gold-wash/35',
            )}
          >
            <span
              className={cn(
                'kpi-value',
                'emphasize' in m &&
                  m.emphasize &&
                  m.value > 0 &&
                  'text-warning-text',
                'success' in m && m.success && 'text-success',
              )}
            >
              {m.value}
            </span>
            <span className="kpi-label">{m.label}</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        <div className="flex flex-col gap-3 border-b border-hairline px-4 py-3.5 sm:flex-row sm:items-center">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="חיפוש במשימות…"
            className="h-11 border-hairline bg-cloud/60 sm:h-10 sm:max-w-xs"
          />
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 sm:hidden"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
          >
            <Filter className="h-4 w-4" />
            {filtersOpen ? 'הסתרת סינונים' : 'סינונים'}
          </Button>
          <div
            className={cn('flex flex-wrap gap-2.5', !filtersOpen && 'hidden sm:flex')}
          >
            <Select
              label="משפחה"
              value={unitId}
              onChange={setUnitId}
              options={[
                { value: 'all', label: 'כל היחידות' },
                ...accessibleUnits.map((u) => ({
                  value: u.id,
                  label: `משפחת ${u.familyName}`,
                })),
              ]}
            />
            <Select
              label="תחום"
              value={domain}
              onChange={setDomain}
              options={[
                { value: 'all', label: 'כל המולקולות/תחומים' },
                ...domains.map((d) => ({ value: d, label: d })),
              ]}
            />
            <label className="inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-hairline px-3 text-[12px] text-slate-gray">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="accent-ink-navy"
              />
              רק עם עדכונים שלא נקראו
            </label>
            {(unitId !== 'all' || domain !== 'all' || unreadOnly) && (
              <button
                type="button"
                className="min-h-10 text-[12px] font-semibold text-signal-blue hover:underline"
                onClick={() => {
                  setUnitId('all')
                  setDomain('all')
                  setUnreadOnly(false)
                }}
              >
                נקה סינונים
              </button>
            )}
          </div>
        </div>

        <div
          className="flex gap-1.5 overflow-x-auto border-b border-hairline bg-soft-cyan/40 px-3 py-2.5 sm:gap-1 sm:py-2"
          role="tablist"
          aria-label="תצוגות משימות"
        >
          {viewTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={view === t.id}
              onClick={() => setView(t.id)}
              className={cn(
                'filter-chip cursor-pointer',
                view === t.id ? 'filter-chip-active' : 'filter-chip-idle',
              )}
            >
              {t.label}
              <span className="meta-xs-hide">{` (${t.count})`}</span>
            </button>
          ))}
        </div>

        <div className="hidden xl:grid xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 border-e border-hairline">
            <div className="grid grid-cols-[auto_1fr_130px_110px_88px] gap-2 border-b border-hairline bg-cloud/80 px-4 py-2.5 text-[12px] font-semibold text-slate-gray">
              <span className="w-5" aria-hidden />
              <span>משימה</span>
              <span>משפחה</span>
              <span>אחראי</span>
              <span>יעד</span>
            </div>
            <TaskTable
              tasks={filtered}
              selectedId={selected?.id}
              canCreate={allowCreate}
              onSelect={(t) => setSelectedId(t.id)}
            />
          </div>
          <TaskDrawer
            task={selected}
            messages={drawerMessages}
            note={drawerNote}
            onNoteChange={setDrawerNote}
            onPost={() => void postDrawerNote()}
          />
        </div>

        <div className="xl:hidden">
          <TaskList
            tasks={filtered}
            selectedId={selected?.id}
            onSelect={(t) => {
              setSelectedId(t.id)
              navigate(`/tasks/${t.id}`)
            }}
          />
        </div>
      </div>
    </div>
  )
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="inline-flex min-h-10 items-center gap-2 text-[12px] text-slate-gray">
      <span className="hidden font-medium sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 min-h-10 cursor-pointer rounded-[10px] border border-hairline bg-paper px-2.5 text-[12px] text-ink-navy transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal-blue"
        aria-label={label}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function TaskTable({
  tasks,
  selectedId,
  canCreate,
  onSelect,
}: {
  tasks: Task[]
  selectedId?: string
  canCreate: boolean
  onSelect: (t: Task) => void
}) {
  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
        <p className="text-[14px] font-medium text-ink-navy">אין משימות להצגה</p>
        <p className="max-w-sm text-[13px] text-slate-gray">
          {canCreate
            ? 'נסו תצוגה אחרת או פתחו משימה חדשה ליחידה באחריותכם.'
            : 'נסו תצוגה אחרת. יצירת משימה שמורה למת״ם.'}
        </p>
        {canCreate && (
          <Link
            to="/tasks/new"
            className="text-[13px] font-semibold text-signal-blue hover:underline"
          >
            פתיחת משימה חדשה
          </Link>
        )}
      </div>
    )
  }

  return (
    <ul>
      {tasks.map((task) => {
        const unit = getUnit(task.unitId)
        const owner = getUser(task.ownerId)
        const waiting = task.waitingOnIds.map(getUser).filter(Boolean)[0]
        return (
          <li key={task.id}>
            <button
              type="button"
              onClick={() => onSelect(task)}
              aria-pressed={selectedId === task.id}
              className={cn(
                'data-row grid w-full cursor-pointer grid-cols-[auto_1fr_130px_110px_88px] items-center gap-2 border-b border-hairline px-4 py-3.5 text-start transition-colors duration-150 hover:bg-soft-cyan',
                selectedId === task.id && 'bg-info-wash',
              )}
            >
              <span className="sr-only">
                עדיפות: {priorityLabel[task.priority]}
              </span>
              <span
                className={cn(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[10px] font-bold',
                  task.priority === 'urgent'
                    ? 'bg-danger-bg text-danger'
                    : task.priority === 'high'
                      ? 'bg-warning-bg text-warning-text'
                      : 'bg-soft-cyan text-slate-gray',
                )}
                aria-hidden
                title={priorityLabel[task.priority]}
              >
                {task.priority === 'urgent'
                  ? 'ד'
                  : task.priority === 'high'
                    ? 'ג'
                    : 'ר'}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] tabular-nums text-mist-gray">
                    {task.number}
                  </span>
                  <DuePill task={task} />
                </div>
                <div className="truncate text-[13px] font-medium text-ink-navy">
                  {task.title}
                </div>
              </div>
              <div className="truncate text-[12px] text-slate-gray">
                משפחת {unit?.familyName ?? '—'}
              </div>
              <div className="truncate text-[12px] text-slate-gray">
                {waiting?.name ?? owner?.name ?? '—'}
              </div>
              <div className="text-[12px] tabular-nums text-mist-gray">
                {task.dueDate ?? '—'}
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function DuePill({ task }: { task: Task }) {
  if (task.status === 'done' || task.status === 'closed') {
    return (
      <Badge tone="success">
        <CheckCircle2 className="me-1 h-3 w-3" aria-hidden />
        הושלמה
      </Badge>
    )
  }
  if (isOverdue(task)) return <Badge tone="danger">חורגת</Badge>
  if (task.needsAttention) return <Badge tone="danger">דורש טיפול</Badge>
  if (task.status === 'waiting') return <Badge tone="warning">ממתינה</Badge>
  return <Badge tone="info">{statusLabel[task.status]}</Badge>
}

function TaskDrawer({
  task,
  messages,
  note,
  onNoteChange,
  onPost,
}: {
  task?: Task
  messages: { id: string; body: string; authorId: string; createdAt: string }[]
  note: string
  onNoteChange: (v: string) => void
  onPost: () => void
}) {
  if (!task) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-[13px] text-slate-gray">בחרו משימה מהטבלה</p>
      </div>
    )
  }

  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  const owner = getUser(task.ownerId)
  const participants = task.participantIds.map(getUser).filter(Boolean)

  return (
    <div className="flex max-h-[calc(100vh-14rem)] flex-col overflow-hidden bg-paper">
      <div className="border-b border-hairline px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium tabular-nums text-mist-gray">
            {task.number}
          </span>
          <Badge
            tone={
              task.priority === 'urgent' || task.priority === 'high'
                ? 'danger'
                : 'info'
            }
          >
            {priorityLabel[task.priority]}
          </Badge>
        </div>
        <p className="mt-1.5 text-[12px] text-mist-gray">
          נוצר · {task.createdAt.slice(0, 10)}
        </p>
        <h2 className="mt-2 text-[16px] font-semibold leading-snug tracking-tight">
          {task.title}
        </h2>
        <p className="mt-1.5 text-[12px] text-slate-gray">
          תיק יחידה:{' '}
          <Link
            to={`/units/${task.unitId}`}
            className="font-medium text-signal-blue hover:underline"
          >
            משפחת {unit?.familyName}
            {member ? ` · ${member.name}` : ''}
          </Link>
        </p>
        <p className="mt-1 text-[12px] text-slate-gray">
          אחראי: <span className="font-medium text-ink-navy">{owner?.name}</span>
        </p>
      </div>

      <div className="space-y-5 overflow-y-auto px-5 py-4">
        <div>
          <p className="section-label mb-2">סטטוס נוכחי</p>
          <p className="text-[13px] font-medium text-ink-navy">
            {statusLabel[task.status]}
          </p>
          <p className="mt-1 text-[12px] text-slate-gray">
            לשינוי סטטוס פתחו את{' '}
            <Link
              to={`/tasks/${task.id}`}
              className="font-semibold text-signal-blue hover:underline"
            >
              פרטי המשימה
            </Link>
            .
          </p>
        </div>

        <div>
          <p className="section-label mb-2">גורמים משתתפים</p>
          <ul className="space-y-2">
            {participants.map((p) => (
              <li
                key={p!.id}
                className="flex items-center justify-between text-[12px]"
              >
                <span className="font-medium">{p!.name}</span>
                <Badge tone="success">מעורב</Badge>
              </li>
            ))}
            {participants.length === 0 && (
              <li className="text-[12px] text-mist-gray">אין משתתפים נוספים</li>
            )}
          </ul>
        </div>

        <div>
          <p className="section-label mb-1.5">
            הערות ויומן פעולות ({messages.length})
          </p>
          <ul className="space-y-2">
            {messages.map((m) => {
              const author = getUser(m.authorId)
              return (
                <li key={m.id} className="border-b border-hairline pb-2 last:border-0">
                  <div className="mb-0.5 flex items-center gap-2 text-[12px]">
                    <span className="font-semibold">{author?.name ?? 'משתמש'}</span>
                    <span className="text-mist-gray">
                      {formatRelativeHe(m.createdAt)}
                    </span>
                  </div>
                  <p className="text-[12px] leading-relaxed text-slate-gray">
                    {m.body}
                  </p>
                </li>
              )
            })}
          </ul>
          <div className="mt-2 space-y-2">
            <Textarea
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="הוסיפו עדכון קצר למשימה…"
              className="min-h-[56px] text-[13px]"
              aria-label="עדכון למשימה"
            />
            <Button size="sm" disabled={!note.trim()} onClick={onPost}>
              פרסום
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-auto flex gap-2 border-t border-hairline px-4 py-2.5">
        <Button size="sm" className="flex-1" asChild>
          <Link to={`/tasks/${task.id}`}>מעבר לתיק המלא</Link>
        </Button>
      </div>
    </div>
  )
}
