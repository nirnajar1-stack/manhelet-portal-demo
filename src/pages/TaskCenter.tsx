import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Filter, Save } from 'lucide-react'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { TaskList } from '@/components/tasks/TaskList'
import { Due, Holder, PageHeader, Reasons, StatusBadge, Pending } from '@/components/work/WorkUi'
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
  selectTaskRows,
  type SortDir,
  type TaskSortKey,
  type TaskView,
} from '@/lib/task-queue'
import { cn, formatDateHe, formatRelativeHe } from '@/lib/utils'
import { handlerLabel } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { Task, TaskPriority, TaskStatus } from '@/types'

const SAVED_VIEW_KEY = 'manhelet-task-center-view'
type ViewDef = { id: TaskView; label: string; hint: string }
const MATAM_VIEWS: ViewDef[] = [
  { id: 'treatment', label: 'דורשות התייחסות', hint: 'משימות בעדיפות גבוהה, באיחור, עם תגובה חדשה או עם סימון «דורש טיפול»' },
  { id: 'active', label: 'כל הפעילות', hint: 'כל המשימות שטרם הושלמו' },
  { id: 'open', label: 'פתוחות ובטיפול', hint: 'משימות בסטטוס פתוחה או בטיפול' },
  { id: 'waiting', label: 'ממתינות', hint: 'משימות בסטטוס ממתינה' },
  { id: 'done', label: 'הושלמו', hint: 'משימות שהושלמו או נסגרו' },
]
const GOV_VIEWS: ViewDef[] = [
  { id: 'mine', label: 'הופנו אליי', hint: 'משימות פתוחות שהופנו למענה שלך' },
  { id: 'active', label: 'כל הפעילות', hint: 'כל המשימות הפתוחות שבהן יש לך חלק' },
  { id: 'done', label: 'הושלמו', hint: 'משימות שהמת״ם סגר' },
  { id: 'all', label: 'הכול', hint: 'כל המשימות שבהן יש לך חלק' },
]
const SORTS: { value: string; label: string }[] = [
  { value: 'urgency:desc', label: 'הדחופות תחילה' },
  { value: 'due:asc', label: 'היעד הקרוב תחילה' },
  { value: 'due:desc', label: 'היעד הרחוק תחילה' },
  { value: 'updated:desc', label: 'עודכנו לאחרונה' },
  { value: 'updated:asc', label: 'לא עודכנו זמן רב' },
  { value: 'priority:desc', label: 'עדיפות גבוהה תחילה' },
  { value: 'created:desc', label: 'נפתחו לאחרונה' },
  { value: 'created:asc', label: 'הוותיקות תחילה' },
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

function readView(value: string | null, views: ViewDef[]): TaskView {
  return views.some((view) => view.id === value) ? (value as TaskView) : views[0].id
}

function readSort(value: string | null): TaskSortKey {
  return SORTS.some((sort) => sort.value.startsWith(`${value}:`)) ? (value as TaskSortKey) : 'urgency'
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
  const [inlineOpen, setInlineOpen] = useState(false)
  const [wide, setWide] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1280px)').matches,
  )
  const [hasSavedView, setHasSavedView] = useState(false)
  const allowCreate = canCreateTask(currentUser)
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])

  const isGov = currentUser.role === 'molecule'
  const views = isGov ? GOV_VIEWS : MATAM_VIEWS
  const view = readView(params.get('view'), views)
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
      viewerId: currentUser.id,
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
      currentUser.id,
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

  const viewTabs = views.map((item) => ({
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
      sort: next,
      dir: next === 'due' ? 'asc' : 'desc',
    })
  }

  const filterCount = [unitId !== 'all', memberId !== 'all', domain !== 'all', status, priority, waitingOnId !== 'all', rehab !== 'all', updatesOnly, dueFrom, dueTo].filter(Boolean).length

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
        label: handlerLabel(user.id),
      }))}
      onChange={updateParams}
    />
  )

  return (
    <div className="page-stack">
      <PageHeader
        title={isGov ? 'המשימות שלי' : 'משימות'}
        lede={views.find((item) => item.id === view)?.hint}
        actions={
          allowCreate ? (
            <Button asChild>
              <Link to="/tasks/new">משימה חדשה</Link>
            </Button>
          ) : undefined
        }
      />
      {isGov && <Pending>היקף המידע לנציג: רק משימות שבהן הנציג משתתף. הנציג יכול להגיב בלבד.</Pending>}

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        <div
          className="flex flex-wrap gap-1 border-b border-hairline px-3 py-2"
          role="tablist"
          aria-label="תצוגות משימות"
        >
          {viewTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() => updateParams({ view: tab.id, task: null })}
              className={cn(
                'filter-chip shrink-0 cursor-pointer gap-1.5 !px-3 !text-[13px]',
                view === tab.id ? 'filter-chip-active' : 'filter-chip-idle',
              )}
            >
              {tab.label}
              <span className="font-semibold tabular-nums">{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-b border-hairline px-4 py-3">
          <div className="flex items-center gap-2">
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="חיפוש משימה, אדם או משפחה"
              aria-label="חיפוש משימות"
              className="h-10 min-w-0 flex-1 sm:max-w-sm"
            />
            <Button
              variant="outline"
              className="shrink-0"
              onClick={() =>
                window.matchMedia('(min-width: 640px)').matches
                  ? setInlineOpen((open) => !open)
                  : setFiltersOpen(true)
              }
              aria-expanded={filtersOpen || inlineOpen}
            >
              <Filter className="h-4 w-4" aria-hidden />
              סינון
              {filterCount > 0 && <span className="rounded-full bg-ink-navy px-1.5 text-[12px] text-paper">{filterCount}</span>}
            </Button>
            <div className="ms-auto hidden sm:block">
              <SortSelect sort={sort} dir={dir} onChange={updateParams} />
            </div>
          </div>
          {inlineOpen && (
            <div className="hidden space-y-3 rounded-lg bg-cloud p-3 sm:block">
              {filterControls}
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={saveView}>
                  <Save className="h-3.5 w-3.5" aria-hidden />
                  שמירת הסינון
                </Button>
                {hasSavedView && (
                  <Button size="sm" variant="ghost" onClick={restoreView}>
                    טעינת סינון שמור
                  </Button>
                )}
              </div>
            </div>
          )}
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

        {explicit && !filtered.some((task) => task.id === explicit.id) && (
          <p className="border-b border-hairline bg-cloud px-4 py-2 text-[13px] text-slate-gray">
            המשימה שמוצגת בפרטים כבר אינה שייכת לתצוגה הזו.
          </p>
        )}

        {!ready ? (
          <p className="px-4 py-12 text-center text-[14px] text-slate-gray" role="status">
            טוען משימות…
          </p>
        ) : (
          <>
            <div
              className={cn(
                'hidden xl:grid',
                explicit && 'xl:grid-cols-[minmax(0,1fr)_25rem]',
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
              {explicit && wide && (
                <div className="min-h-0 min-w-0 border-s border-hairline">
                  <TaskDetailPanel
                    key={explicit.id}
                    task={explicit}
                    variant="side"
                    onClose={() => updateParams({ task: null })}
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
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        label="תחום"
        value={domain}
        onChange={(value) => onChange({ domain: value === 'all' ? null : value })}
        options={[
          { value: 'all', label: 'כל התחומים' },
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
        label="עדיפות"
        value={priority}
        onChange={(value) =>
          onChange({ priority: value === 'all' ? null : value })
        }
        options={[
          { value: 'all', label: 'כל העדיפויות' },
          ...PRIORITIES.map((item) => ({
            value: item,
            label: priorityLabel[item],
          })),
        ]}
      />
      <Select
        label="ממתינה ל"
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
      <label className="flex min-w-0 flex-col gap-1 text-[12px] text-slate-gray">
        <span className="font-medium">יעד מתאריך</span>
        <input
          type="date"
          value={dueFrom}
          aria-label="יעד מתאריך"
          onChange={(event) => onChange({ dueFrom: event.target.value || null })}
          className="h-10 w-full rounded-[10px] border border-hairline bg-paper px-2 text-[13px] text-ink-navy"
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-[12px] text-slate-gray">
        <span className="font-medium">יעד עד תאריך</span>
        <input
          type="date"
          value={dueTo}
          aria-label="יעד עד תאריך"
          onChange={(event) => onChange({ dueTo: event.target.value || null })}
          className="h-10 w-full rounded-[10px] border border-hairline bg-paper px-2 text-[13px] text-ink-navy"
        />
      </label>
      <label className="inline-flex min-h-11 items-center gap-2 self-end text-[13px] text-ink-navy sm:min-h-10">
        <input
          type="checkbox"
          checked={updatesOnly}
          onChange={(event) =>
            onChange({ updates: event.target.checked ? '1' : null })
          }
          className="accent-ink-navy"
        />
        רק עם תגובה חדשה
      </label>
      <label className="flex flex-col gap-1 text-[12px] text-slate-gray sm:hidden">
        <span className="font-medium">מיון</span>
        <SortSelect sort={sort} dir={dir} onChange={onChange} />
      </label>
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
      label: `ממתינה ל${getUser(waitingOnId)?.name ?? ''}`,
    })
  }
  if (rehab === 'rehab') chips.push({ key: 'rehab', label: 'שיקום' })
  if (rehab === 'routine') chips.push({ key: 'rehab', label: 'ללא שיקום' })
  if (updatesOnly) chips.push({ key: 'updates', label: 'תגובה חדשה' })
  if (dueFrom) chips.push({ key: 'dueFrom', label: `יעד מ־${formatDateHe(dueFrom)}` })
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
    <label className="flex min-w-0 flex-col gap-1 text-[12px] text-slate-gray">
      <span className="font-medium">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full min-w-0 cursor-pointer rounded-[10px] border border-hairline bg-paper px-2 text-[13px] text-ink-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal-blue"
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

function SortSelect({ sort, dir, onChange }: { sort: TaskSortKey; dir: SortDir; onChange: (patch: Record<string, string | null>) => void }) {
  const value = `${sort}:${dir}`
  return (
    <select
      aria-label="מיון משימות"
      value={value}
      onChange={(event) => {
        const [nextSort, nextDir] = event.target.value.split(':')
        onChange({ sort: nextSort, dir: nextDir })
      }}
      className="h-10 cursor-pointer rounded-[10px] border border-hairline bg-paper px-2.5 text-[13px] text-ink-navy"
    >
      {!SORTS.some((item) => item.value === value) && <option value={value}>מיון מותאם</option>}
      {SORTS.map((item) => (
        <option key={item.value} value={item.value}>{item.label}</option>
      ))}
    </select>
  )
}

const fullColumns =
  'grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)]'
const compactColumns = 'grid-cols-[minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,1fr)]'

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
            'grid gap-3 border-b border-hairline bg-cloud px-4 py-2.5 text-[12px] font-semibold text-slate-gray',
            columns,
          )}
          role="row"
        >
          <span>משימה</span>
          <span>עבור</span>
          {!compact && <span>סטטוס</span>}
          {!compact && <span>אצל מי</span>}
          <SortHeader label="יעד" sortKey="due" active={sort} dir={dir} onSort={onSort} />
          {!compact && <SortHeader label="עדכון" sortKey="updated" active={sort} dir={dir} onSort={onSort} />}
        </div>
        <ul>
          {tasks.map((task) => {
            const unit = getUnit(task.unitId)
            const member = getMember(task.unitId, task.memberId)
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onSelect(task)}
                  aria-pressed={selectedId === task.id}
                  className={cn(
                    'data-row grid w-full cursor-pointer items-center gap-3 border-b border-hairline px-4 py-3 text-start text-[13px] hover:bg-soft-cyan',
                    columns,
                    selectedId === task.id && 'bg-info-wash',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-ink-navy">{task.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-gray">
                      <span>{task.domain}</span>
                      <Reasons task={task} />
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-ink-navy">{member?.name ?? `משפחת ${unit?.familyName ?? ''}`}</span>
                    {compact && (
                      <span className="block text-[12px]">
                        <Holder task={task} />
                      </span>
                    )}
                  </span>
                  {!compact && (
                    <>
                      <span><StatusBadge task={task} /></span>
                      <span className="min-w-0"><Holder task={task} /></span>
                    </>
                  )}
                  <span><Due task={task} /></span>
                  {!compact && <span className="text-slate-gray">{formatRelativeHe(task.updatedAt)}</span>}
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
            : 'אפשר לעבור לתצוגה אחרת.'}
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
