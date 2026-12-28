import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Filter, Save } from 'lucide-react'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { TaskList } from '@/components/tasks/TaskList'
import { AssumptionBanner } from '@/components/ui/assumption'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  getMember,
  getUnit,
  getUser,
  priorityLabel,
  statusLabel,
  users,
} from '@/data/mock'
import { canCreateTask, matamCaseloadTasks, visibleTasks, visibleUnits } from '@/lib/access'
import {
  countTaskView,
  isOverdue,
  selectTaskRows,
  type SortDir,
  type TaskSortKey,
  type TaskView,
} from '@/lib/task-queue'
import { cn, formatDateHe, formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Task, TaskPriority, TaskStatus } from '@/types'

const SAVED_VIEW_KEY = 'manhelet-task-center-view'
const VIEWS: { id: TaskView; label: string }[] = [
  { id: 'treatment', label: 'לטיפול' },
  { id: 'open', label: 'פתוחות' },
  { id: 'waiting', label: 'ממתינות' },
  { id: 'done', label: 'הושלמו' },
  { id: 'all', label: 'הכול' },
]
const SORTS: { id: TaskSortKey; label: string }[] = [
  { id: 'updated', label: 'עדכון אחרון' },
  { id: 'due', label: 'יעד' },
  { id: 'priority', label: 'דחיפות' },
  { id: 'created', label: 'יצירה' },
]
const STATUSES: TaskStatus[] = [
  'open',
  'in_progress',
  'waiting',
  'done',
  'closed',
]
const PRIORITIES: TaskPriority[] = ['urgent', 'high', 'medium', 'low']

function namesOf(task: Task) {
  return {
    unit: getUnit(task.unitId)?.familyName,
    member: getMember(task.unitId, task.memberId)?.name,
  }
}

function readView(value: string | null): TaskView {
  return VIEWS.some((view) => view.id === value) ? (value as TaskView) : 'treatment'
}

function readSort(value: string | null): TaskSortKey {
  return SORTS.some((sort) => sort.id === value) ? (value as TaskSortKey) : 'updated'
}

function readDir(value: string | null): SortDir {
  return value === 'asc' ? 'asc' : 'desc'
}

function readStatus(value: string | null): TaskStatus | undefined {
  return STATUSES.includes(value as TaskStatus) ? (value as TaskStatus) : undefined
}

function readPriority(value: string | null): TaskPriority | undefined {
  return PRIORITIES.includes(value as TaskPriority)
    ? (value as TaskPriority)
    : undefined
}

export function TaskCenter() {
  const {
    tasks,
    refreshTasks,
    searchQuery,
    setSearchQuery,
    currentUser,
    showToast,
    seenReplyIds,
  } = useApp()
  const [params, setParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [wide, setWide] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1280px)').matches,
  )
  const [hasSavedView, setHasSavedView] = useState(false)
  const allowCreate = canCreateTask(currentUser)
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])

  const view = readView(params.get('view'))
  const sort = readSort(params.get('sort'))
  const dir = readDir(params.get('dir'))
  const unitId = params.get('unit') ?? 'all'
  const memberId = params.get('member') ?? 'all'
  const domain = params.get('domain') ?? 'all'
  const status = readStatus(params.get('status'))
  const priority = readPriority(params.get('priority'))
  const waitingOnId = params.get('waiting') ?? 'all'
  const rehab = params.get('rehab') === 'rehab' || params.get('rehab') === 'routine'
    ? params.get('rehab')
    : 'all'
  const updatesOnly = params.get('updates') === '1'
  const dueFrom = params.get('dueFrom') ?? ''
  const dueTo = params.get('dueTo') ?? ''
  const selectedId = params.get('task')

  useEffect(() => {
    let cancelled = false
    void refreshTasks().finally(() => {
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [refreshTasks])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)')
    const apply = () => setWide(media.matches)
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    try {
      setHasSavedView(Boolean(localStorage.getItem(SAVED_VIEW_KEY)))
    } catch {
      setHasSavedView(false)
    }
  }, [])

  function updateParams(
    patch: Record<string, string | null>,
    replace = false,
  ) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (!value) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace })
  }

  const accessibleTasks = useMemo(() => {
    if (currentUser.role === 'matam') return matamCaseloadTasks(currentUser, tasks)
    return visibleTasks(currentUser, tasks)
  }, [tasks, currentUser])

  const accessibleUnits = useMemo(
    () => visibleUnits(currentUser),
    [currentUser],
  )

  const domains = useMemo(
    () => Array.from(new Set(accessibleTasks.map((task) => task.domain))),
    [accessibleTasks],
  )

  const members = useMemo(() => {
    const rows = new Map<string, string>()
    for (const task of accessibleTasks) {
      const member = getMember(task.unitId, task.memberId)
      if (member) rows.set(member.id, member.name)
    }
    return Array.from(rows, ([id, label]) => ({ id, label }))
  }, [accessibleTasks])

  const waitingOptions = useMemo(() => {
    const ids = new Set(accessibleTasks.flatMap((task) => task.waitingOnIds))
    return users.filter((user) => ids.has(user.id))
  }, [accessibleTasks])

  const filters = useMemo(
    () => ({
      unitId: unitId === 'all' ? undefined : unitId,
      memberId: memberId === 'all' ? undefined : memberId,
      domain: domain === 'all' ? undefined : domain,
      status,
      priority,
      waitingOnId: waitingOnId === 'all' ? undefined : waitingOnId,
      rehab: rehab === 'all' ? undefined : (rehab as 'rehab' | 'routine'),
      updatesOnly,
      dueFrom: dueFrom || undefined,
      dueTo: dueTo || undefined,
      seenReplyIds: seen,
    }),
    [
      unitId,
      memberId,
      domain,
      status,
      priority,
      waitingOnId,
      rehab,
      updatesOnly,
      dueFrom,
      dueTo,
      seen,
    ],
  )

  const filtered = useMemo(
    () =>
      selectTaskRows(accessibleTasks, {
        view,
        filters,
        query: searchQuery,
        sort,
        dir,
        namesOf,
      }),
    [accessibleTasks, view, filters, searchQuery, sort, dir],
  )

  const viewTabs = VIEWS.map((item) => ({
    ...item,
    count: countTaskView(accessibleTasks, item.id, {
      filters,
      query: searchQuery,
      namesOf,
    }),
  }))

  const explicit = accessibleTasks.find((task) => task.id === selectedId)
  const filtersActive =
    unitId !== 'all' ||
    memberId !== 'all' ||
    domain !== 'all' ||
    Boolean(status) ||
    Boolean(priority) ||
    waitingOnId !== 'all' ||
    rehab !== 'all' ||
    updatesOnly ||
    Boolean(dueFrom) ||
    Boolean(dueTo) ||
    Boolean(searchQuery.trim())

  function selectTask(task: Task) {
    updateParams({ task: task.id })
  }

  function clearFilters() {
    updateParams({
      unit: null,
      member: null,
      domain: null,
      status: null,
      priority: null,
      waiting: null,
      rehab: null,
      updates: null,
      dueFrom: null,
      dueTo: null,
    })
    setSearchQuery('')
  }

  function saveView() {
    const stored = new URLSearchParams(params)
    stored.delete('task')
    try {
      localStorage.setItem(SAVED_VIEW_KEY, stored.toString())
      setHasSavedView(true)
      showToast('התצוגה נשמרה בדפדפן זה')
    } catch {
      showToast('לא ניתן לשמור את התצוגה בדפדפן זה')
    }
  }

  function restoreView() {
    try {
      const raw = localStorage.getItem(SAVED_VIEW_KEY)
      if (!raw) {
        showToast('אין תצוגה שמורה')
        return
      }
      setParams(new URLSearchParams(raw))
      showToast('התצוגה השמורה שוחזרה')
    } catch {
      showToast('לא ניתן לשחזר את התצוגה')
    }
  }

  function toggleSort(next: TaskSortKey) {
    if (sort === next) {
      updateParams({ sort: next, dir: dir === 'asc' ? 'desc' : 'asc' })
      return
    }
    updateParams({
      sort: next === 'updated' ? null : next,
      dir: next === 'due' || next === 'created' ? 'asc' : null,
    })
  }

  const filterControls = (
    <FilterControls
      unitId={unitId}
      memberId={memberId}
      domain={domain}
      status={status ?? 'all'}
      priority={priority ?? 'all'}
      waitingOnId={waitingOnId}
      rehab={rehab ?? 'all'}
      updatesOnly={updatesOnly}
      dueFrom={dueFrom}
      dueTo={dueTo}
      sort={sort}
      dir={dir}
      units={accessibleUnits.map((unit) => ({
        value: unit.id,
        label: `משפחת ${unit.familyName}`,
      }))}
      members={members.map((member) => ({
        value: member.id,
        label: member.label,
      }))}
      domains={domains}
      waiting={waitingOptions.map((user) => ({
        value: user.id,
        label: user.name,
      }))}
      onChange={updateParams}
      onClear={filtersActive ? clearFilters : undefined}
    />
  )

  return (
    <div className="page-stack motion-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="page-title">מרכז המשימות והמעקב</h1>
          <p className="page-lede" role="status">
            {ready ? `${filtered.length} משימות בתצוגה` : 'טוען משימות…'}
            <span className="meta-xs-hide"> · לפי הרשאות שיוך יחידות</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {allowCreate && (
            <Button size="sm" asChild>
              <Link to="/tasks/new">+ משימה חדשה</Link>
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="hidden sm:inline-flex"
            onClick={saveView}
          >
            <Save className="h-3.5 w-3.5" aria-hidden />
            שמירת תצוגה
          </Button>
          {hasSavedView && (
            <Button
              size="sm"
              variant="outline"
              className="hidden sm:inline-flex"
              onClick={restoreView}
            >
              שחזור תצוגה
            </Button>
          )}
        </div>
      </div>

      <AssumptionBanner className="hidden sm:flex">
        שורת התצוגות היא מקור הסינון. המונה בכל תצוגה הוא מספר המשימות שמופיעות
        בה. «דורש טיפול» הוא אינדיקטור נפרד מסטטוס.
      </AssumptionBanner>

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        <div className="flex flex-col gap-3 border-b border-hairline px-4 py-3.5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="חיפוש לפי כותרת, מספר, תיאור, אדם או יחידה"
              aria-label="חיפוש משימות"
              className="h-11 border-hairline bg-cloud/60 sm:h-10 sm:max-w-md"
            />
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 sm:hidden"
              onClick={() => setFiltersOpen(true)}
              aria-expanded={filtersOpen}
            >
              <Filter className="h-4 w-4" />
              סינון ומיון
            </Button>
            <label className="hidden items-center gap-2 text-[12px] text-slate-gray sm:inline-flex">
              <span>מיון</span>
              <select
                aria-label="מיון משימות"
                value={`${sort}:${dir}`}
                onChange={(event) => {
                  const [nextSort, nextDir] = event.target.value.split(':')
                  updateParams({
                    sort: nextSort === 'updated' ? null : nextSort,
                    dir: nextDir === 'desc' ? null : nextDir,
                  })
                }}
                className="h-10 cursor-pointer rounded-[10px] border border-hairline bg-paper px-2.5 text-[12px] text-ink-navy"
              >
                {SORTS.flatMap((item) => [
                  <option key={`${item.id}:desc`} value={`${item.id}:desc`}>
                    {item.label} · יורד
                  </option>,
                  <option key={`${item.id}:asc`} value={`${item.id}:asc`}>
                    {item.label} · עולה
                  </option>,
                ])}
              </select>
            </label>
          </div>
          <div className="hidden sm:block">{filterControls}</div>
          <ActiveFilters
            unitId={unitId}
            memberId={memberId}
            domain={domain}
            status={status}
            priority={priority}
            waitingOnId={waitingOnId}
            rehab={rehab ?? 'all'}
            updatesOnly={updatesOnly}
            dueFrom={dueFrom}
            dueTo={dueTo}
            query={searchQuery}
            units={accessibleUnits}
            members={members}
            onRemove={(key) => {
              if (key === 'query') setSearchQuery('')
              else updateParams({ [key]: null })
            }}
            onClear={filtersActive ? clearFilters : undefined}
          />
        </div>

        <div
          className="flex gap-1.5 overflow-x-auto border-b border-hairline bg-soft-cyan/40 px-3 py-2.5 sm:gap-1 sm:py-2"
          role="tablist"
          aria-label="תצוגות משימות"
        >
          {viewTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() =>
                updateParams({ view: tab.id === 'treatment' ? null : tab.id })
              }
              className={cn(
                'filter-chip shrink-0 cursor-pointer',
                view === tab.id ? 'filter-chip-active' : 'filter-chip-idle',
              )}
            >
              {tab.label}
              <span>{` (${tab.count})`}</span>
            </button>
          ))}
        </div>

        {!ready ? (
          <p className="px-4 py-12 text-center text-[14px] text-slate-gray" role="status">
            טוען משימות…
          </p>
        ) : (
          <>
            <div
              className={cn(
                'hidden xl:grid',
                explicit && 'xl:grid-cols-[minmax(0,1fr)_22rem]',
              )}
            >
              <div className="min-w-0">
                <TaskTable
                  tasks={filtered}
                  selectedId={explicit?.id}
                  canCreate={allowCreate}
                  sort={sort}
                  dir={dir}
                  compact={Boolean(explicit)}
                  onSort={toggleSort}
                  onSelect={selectTask}
                  filtersActive={filtersActive}
                  onClear={clearFilters}
                />
              </div>
              {explicit && (
                <div className="min-h-0 min-w-0 border-s border-hairline">
                  <TaskDetailPanel
                    key={explicit.id}
                    task={explicit}
                    variant="side"
                  />
                </div>
              )}
            </div>
            <div className="xl:hidden">
              {filtered.length === 0 ? (
                <EmptyState
                  canCreate={allowCreate}
                  filtersActive={filtersActive}
                  onClear={clearFilters}
                />
              ) : (
                <TaskList
                  tasks={filtered}
                  selectedId={explicit?.id}
                  onSelect={selectTask}
                />
              )}
            </div>
          </>
        )}
      </div>

      {explicit && !filtered.some((task) => task.id === explicit.id) && (
        <p className="text-[13px] text-slate-gray">
          המשימה {explicit.number} נשארת פתוחה בפרטים, והיא אינה מופיעה בתצוגה
          הנוכחית אחרי העדכון.
        </p>
      )}

      {filtersOpen && (
        <ScreenOverlay>
          <div className="fixed inset-0 z-[80] flex items-end bg-ink-navy/50">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="סינון ומיון"
              className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-hairline bg-paper p-4 pb-8 shadow-xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[16px] font-semibold">סינון ומיון</h2>
                <Button size="sm" variant="ghost" onClick={() => setFiltersOpen(false)}>
                  סגור
                </Button>
              </div>
              {filterControls}
              <Button className="mt-4 w-full" onClick={() => setFiltersOpen(false)}>
                הצגת {filtered.length} משימות
              </Button>
            </div>
          </div>
        </ScreenOverlay>
      )}

      {!wide && explicit && (
        <ScreenOverlay>
          <div className="fixed inset-0 z-[80] bg-paper">
            <TaskDetailPanel
              key={explicit.id}
              task={explicit}
              variant="sheet"
              onClose={() => updateParams({ task: null })}
            />
          </div>
        </ScreenOverlay>
      )}
    </div>
  )
}

function ScreenOverlay({ children }: { children: ReactNode }) {
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])
  return createPortal(children, document.body)
}

function FilterControls({
  unitId,
  memberId,
  domain,
  status,
  priority,
  waitingOnId,
  rehab,
  updatesOnly,
  dueFrom,
  dueTo,
  sort,
  dir,
  units,
  members,
  domains,
  waiting,
  onChange,
  onClear,
}: {
  unitId: string
  memberId: string
  domain: string
  status: string
  priority: string
  waitingOnId: string
  rehab: string
  updatesOnly: boolean
  dueFrom: string
  dueTo: string
  sort: TaskSortKey
  dir: SortDir
  units: { value: string; label: string }[]
  members: { value: string; label: string }[]
  domains: string[]
  waiting: { value: string; label: string }[]
  onChange: (patch: Record<string, string | null>) => void
  onClear?: () => void
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <Select
        label="יחידה"
        value={unitId}
        onChange={(value) => onChange({ unit: value === 'all' ? null : value })}
        options={[{ value: 'all', label: 'כל היחידות' }, ...units]}
      />
      <Select
        label="אדם"
        value={memberId}
        onChange={(value) => onChange({ member: value === 'all' ? null : value })}
        options={[{ value: 'all', label: 'כל האנשים' }, ...members]}
      />
      <Select
        label="סיווג"
        value={domain}
        onChange={(value) => onChange({ domain: value === 'all' ? null : value })}
        options={[
          { value: 'all', label: 'כל הסיווגים' },
          ...domains.map((item) => ({ value: item, label: item })),
        ]}
      />
      <Select
        label="סטטוס"
        value={status}
        onChange={(value) => onChange({ status: value === 'all' ? null : value })}
        options={[
          { value: 'all', label: 'כל הסטטוסים' },
          ...STATUSES.map((item) => ({ value: item, label: statusLabel[item] })),
        ]}
      />
      <Select
        label="דחיפות"
        value={priority}
        onChange={(value) =>
          onChange({ priority: value === 'all' ? null : value })
        }
        options={[
          { value: 'all', label: 'כל הדחיפויות' },
          ...PRIORITIES.map((item) => ({
            value: item,
            label: priorityLabel[item],
          })),
        ]}
      />
      <Select
        label="ממתין ל"
        value={waitingOnId}
        onChange={(value) =>
          onChange({ waiting: value === 'all' ? null : value })
        }
        options={[{ value: 'all', label: 'כל הגורמים' }, ...waiting]}
      />
      <Select
        label="שיקום"
        value={rehab}
        onChange={(value) => onChange({ rehab: value === 'all' ? null : value })}
        options={[
          { value: 'all', label: 'כל השיוכים' },
          { value: 'rehab', label: 'משויכות לשיקום' },
          { value: 'routine', label: 'ללא שיוך שיקום' },
        ]}
      />
      <label className="inline-flex min-h-11 items-center gap-2 text-[12px] text-slate-gray sm:min-h-10">
        <span>מיעד</span>
        <input
          type="date"
          value={dueFrom}
          aria-label="יעד מתאריך"
          onChange={(event) => onChange({ dueFrom: event.target.value || null })}
          className="h-11 rounded-[10px] border border-hairline bg-paper px-2 text-[12px] sm:h-10"
        />
      </label>
      <label className="inline-flex min-h-11 items-center gap-2 text-[12px] text-slate-gray sm:min-h-10">
        <span>עד יעד</span>
        <input
          type="date"
          value={dueTo}
          aria-label="יעד עד תאריך"
          onChange={(event) => onChange({ dueTo: event.target.value || null })}
          className="h-11 rounded-[10px] border border-hairline bg-paper px-2 text-[12px] sm:h-10"
        />
      </label>
      <label className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-hairline px-3 text-[12px] text-slate-gray sm:min-h-10">
        <input
          type="checkbox"
          checked={updatesOnly}
          onChange={(event) =>
            onChange({ updates: event.target.checked ? '1' : null })
          }
          className="accent-ink-navy"
        />
        עדכונים חדשים
      </label>
      <label className="inline-flex min-h-11 items-center gap-2 text-[12px] text-slate-gray sm:hidden">
        <span>מיון</span>
        <select
          aria-label="מיון משימות"
          value={`${sort}:${dir}`}
          onChange={(event) => {
            const [nextSort, nextDir] = event.target.value.split(':')
            onChange({
              sort: nextSort === 'updated' ? null : nextSort,
              dir: nextDir === 'desc' ? null : nextDir,
            })
          }}
          className="h-11 flex-1 rounded-[10px] border border-hairline bg-paper px-2 text-[12px]"
        >
          {SORTS.flatMap((item) => [
            <option key={`${item.id}:desc`} value={`${item.id}:desc`}>
              {item.label} · יורד
            </option>,
            <option key={`${item.id}:asc`} value={`${item.id}:asc`}>
              {item.label} · עולה
            </option>,
          ])}
        </select>
      </label>
      {onClear && (
        <button
          type="button"
          className="min-h-11 text-start text-[12px] font-semibold text-signal-blue hover:underline sm:min-h-10"
          onClick={onClear}
        >
          נקה סינונים
        </button>
      )}
    </div>
  )
}

function ActiveFilters({
  unitId,
  memberId,
  domain,
  status,
  priority,
  waitingOnId,
  rehab,
  updatesOnly,
  dueFrom,
  dueTo,
  query,
  units,
  members,
  onRemove,
  onClear,
}: {
  unitId: string
  memberId: string
  domain: string
  status?: TaskStatus
  priority?: TaskPriority
  waitingOnId: string
  rehab: string
  updatesOnly: boolean
  dueFrom: string
  dueTo: string
  query: string
  units: { id: string; familyName: string }[]
  members: { id: string; label: string }[]
  onRemove: (key: string) => void
  onClear?: () => void
}) {
  const chips: { key: string; label: string }[] = []
  if (query.trim()) chips.push({ key: 'query', label: `חיפוש: ${query.trim()}` })
  if (unitId !== 'all') {
    const unit = units.find((item) => item.id === unitId)
    chips.push({ key: 'unit', label: unit ? `משפחת ${unit.familyName}` : 'יחידה' })
  }
  if (memberId !== 'all') {
    chips.push({
      key: 'member',
      label: members.find((item) => item.id === memberId)?.label ?? 'אדם',
    })
  }
  if (domain !== 'all') chips.push({ key: 'domain', label: domain })
  if (status) chips.push({ key: 'status', label: statusLabel[status] })
  if (priority) chips.push({ key: 'priority', label: priorityLabel[priority] })
  if (waitingOnId !== 'all') {
    chips.push({
      key: 'waiting',
      label: `ממתין ל${getUser(waitingOnId)?.name ?? ''}`,
    })
  }
  if (rehab === 'rehab') chips.push({ key: 'rehab', label: 'שיקום' })
  if (rehab === 'routine') chips.push({ key: 'rehab', label: 'ללא שיקום' })
  if (updatesOnly) chips.push({ key: 'updates', label: 'עדכונים חדשים' })
  if (dueFrom) chips.push({ key: 'dueFrom', label: `מיעד ${formatDateHe(dueFrom)}` })
  if (dueTo) chips.push({ key: 'dueTo', label: `עד ${formatDateHe(dueTo)}` })
  if (chips.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="סינונים פעילים">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-soft-cyan px-3 text-[12px] font-medium text-ink-navy"
          onClick={() => onRemove(chip.key)}
        >
          {chip.label}
          <span aria-hidden>×</span>
          <span className="sr-only">הסרת סינון {chip.label}</span>
        </button>
      ))}
      {onClear && (
        <button
          type="button"
          className="text-[12px] font-semibold text-signal-blue hover:underline"
          onClick={onClear}
        >
          ניקוי הכול
        </button>
      )}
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
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-[12px] text-slate-gray sm:min-h-10">
      <span className="font-medium">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 min-h-11 flex-1 cursor-pointer rounded-[10px] border border-hairline bg-paper px-2.5 text-[12px] text-ink-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal-blue sm:h-10 sm:min-h-10 sm:flex-none"
        aria-label={label}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

const fullColumns =
  'grid-cols-[minmax(0,1.7fr)_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_minmax(0,0.75fr)_minmax(0,0.75fr)_minmax(0,0.6fr)_minmax(0,0.65fr)]'
const compactColumns =
  'grid-cols-[minmax(0,1.8fr)_minmax(0,0.8fr)_minmax(0,0.75fr)_minmax(0,0.65fr)]'

function TaskTable({
  tasks,
  selectedId,
  canCreate,
  sort,
  dir,
  compact = false,
  onSort,
  onSelect,
  filtersActive,
  onClear,
}: {
  tasks: Task[]
  selectedId?: string
  canCreate: boolean
  sort: TaskSortKey
  dir: SortDir
  compact?: boolean
  onSort: (key: TaskSortKey) => void
  onSelect: (task: Task) => void
  filtersActive: boolean
  onClear: () => void
}) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        canCreate={canCreate}
        filtersActive={filtersActive}
        onClear={onClear}
      />
    )
  }

  const columns = compact ? compactColumns : fullColumns

  return (
    <div className="overflow-x-auto">
      <div className="min-w-0">
        <div
          className={cn(
            'grid gap-2 border-b border-hairline bg-cloud/80 px-4 py-2.5 text-[12px] font-semibold text-slate-gray',
            columns,
          )}
          role="row"
        >
          <SortHeader label="משימה" sortKey="created" active={sort} dir={dir} onSort={onSort} />
          <span>אדם</span>
          {compact ? (
            <span>סטטוס</span>
          ) : (
            <>
              <span>יחידה</span>
              <span>סטטוס</span>
              <span>אחראי</span>
              <span>ממתין ל</span>
            </>
          )}
          <SortHeader label="יעד" sortKey="due" active={sort} dir={dir} onSort={onSort} />
          {!compact && (
            <SortHeader label="עדכון" sortKey="updated" active={sort} dir={dir} onSort={onSort} />
          )}
        </div>
        <ul>
          {tasks.map((task) => {
            const unit = getUnit(task.unitId)
            const member = getMember(task.unitId, task.memberId)
            const owner = getUser(task.ownerId)
            const waiting = task.waitingOnIds.map(getUser).filter(Boolean)[0]
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onSelect(task)}
                  aria-pressed={selectedId === task.id}
                  className={cn(
                    'data-row grid w-full cursor-pointer items-center gap-2 border-b border-hairline px-4 py-3.5 text-start hover:bg-soft-cyan',
                    columns,
                    selectedId === task.id && 'bg-info-wash',
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] tabular-nums text-mist-gray">
                        {task.number}
                      </span>
                      <span className="text-[11px] text-slate-gray">
                        {priorityLabel[task.priority]}
                      </span>
                    </span>
                    <span className="block truncate text-[13px] font-medium text-ink-navy">
                      {task.title}
                    </span>
                  </span>
                  <span className="min-w-0 truncate text-[12px] text-slate-gray">
                    {member?.name ?? '—'}
                    {compact ? (
                      <span className="mt-0.5 block truncate text-[11px] text-mist-gray">
                        משפחת {unit?.familyName ?? '—'}
                      </span>
                    ) : null}
                  </span>
                  {!compact && (
                    <span className="min-w-0 truncate text-[12px] text-slate-gray">
                      משפחת {unit?.familyName ?? '—'}
                    </span>
                  )}
                  <span className="min-w-0 text-[12px]">
                    <Badge tone={task.status === 'done' || task.status === 'closed' ? 'success' : task.status === 'waiting' ? 'warning' : 'info'}>
                      {statusLabel[task.status]}
                    </Badge>
                    {isOverdue(task) && (
                      <span className="mt-1 block text-[11px] font-semibold text-danger">
                        חורגת
                      </span>
                    )}
                    {task.needsAttention && task.status !== 'done' && task.status !== 'closed' && (
                      <span className="mt-1 block text-[11px] font-semibold text-danger">
                        דורש טיפול
                      </span>
                    )}
                  </span>
                  {!compact && (
                    <>
                      <span className="min-w-0 truncate text-[12px] text-slate-gray">
                        {owner?.name ?? '—'}
                      </span>
                      <span className="min-w-0 truncate text-[12px] text-slate-gray">
                        {waiting?.name ?? '—'}
                      </span>
                    </>
                  )}
                  <span className="text-[12px] text-mist-gray">
                    {task.dueDate ? formatDateHe(task.dueDate) : '—'}
                  </span>
                  {!compact && (
                    <span className="text-[12px] text-mist-gray">
                      {formatRelativeHe(task.updatedAt)}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

function SortHeader({
  label,
  sortKey,
  active,
  dir,
  onSort,
}: {
  label: string
  sortKey: TaskSortKey
  active: TaskSortKey
  dir: SortDir
  onSort: (key: TaskSortKey) => void
}) {
  const pressed = active === sortKey
  return (
    <button
      type="button"
      className="text-start font-semibold text-slate-gray hover:text-ink-navy"
      aria-sort={pressed ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(sortKey)}
    >
      {label}
      {pressed ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
    </button>
  )
}

function EmptyState({
  canCreate,
  filtersActive,
  onClear,
}: {
  canCreate: boolean
  filtersActive: boolean
  onClear: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <CheckCircle2 className="h-5 w-5 text-mist-gray" aria-hidden />
      <p className="text-[14px] font-medium text-ink-navy">
        {filtersActive ? 'אין משימות שתואמות לסינון' : 'אין משימות בתצוגה זו'}
      </p>
      <p className="max-w-sm text-[13px] text-slate-gray">
        {filtersActive
          ? 'נסו לנקות את החיפוש או את הסינון כדי לחזור לרשימה.'
          : canCreate
            ? 'אפשר לעבור לתצוגה אחרת או לפתוח משימה חדשה.'
            : 'אפשר לעבור לתצוגה אחרת. יצירת משימה שמורה למת״ם.'}
      </p>
      {filtersActive ? (
        <Button size="sm" variant="outline" onClick={onClear}>
          נקה סינונים
        </Button>
      ) : canCreate ? (
        <Link
          to="/tasks/new"
          className="text-[13px] font-semibold text-signal-blue hover:underline"
        >
          פתיחת משימה חדשה
        </Link>
      ) : null}
    </div>
  )
}
