import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  Database,
  HeartHandshake,
  Home,
  Menu,
  Plus,
  Search,
  Activity,
  Gift,
  Clapperboard,
  Users,
  X,
} from 'lucide-react'
import { BrandLogo } from '@/components/shell/BrandLogo'
import { EnvSwitcher } from '@/components/shell/EnvSwitcher'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fetchNotifications, markNotificationRead } from '@/api/stubs'
import { searchPortal } from '@/lib/portal-search'
import { users } from '@/data/mock'
import { canCreateTask, matamCaseloadTasks, visibleTasks } from '@/lib/access'
import { isWaitingOnUser, needsTreatment } from '@/lib/task-queue'
import { formatRelativeHe } from '@/lib/utils'
import { latestMessage, useTaskMessages } from '@/lib/work-view'
import { cn } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { NotificationItem } from '@/types'

const matamWorkNav = [
  { to: '/', label: 'היום', icon: Home },
  { to: '/tasks', label: 'משימות', icon: CheckSquare, badgeKey: 'tasks' as const },
  { to: '/units', label: 'יחידות טיפול', icon: Users },
  { to: '/follow-up', label: 'מעקב', icon: Activity },
  { to: '/visits', label: 'ביקורים', icon: CalendarDays },
]

const matamMoreNav = [
  { to: '/programs', label: 'תוכניות והטבות', icon: Gift },
  { to: '/knowledge', label: 'ידע ונהלים', icon: BookOpen },
  { to: '/org', label: 'בית המנהלת', icon: Building2 },
  { to: '/rehab/bank', label: 'בנק מטרות', icon: HeartHandshake },
]

const matamDemoNav = [
  { to: '/rehab-demo', label: 'סייר מודל שיקום', icon: Database },
  { to: '/stageshow', label: 'הדגמות מוצר', icon: Clapperboard },
]

const matamNav = [...matamWorkNav, ...matamMoreNav, ...matamDemoNav]

const moleculeWorkNav = [
  { to: '/molecule', label: 'היום', icon: Home },
  { to: '/tasks', label: 'המשימות שלי', icon: CheckSquare, badgeKey: 'tasks' as const },
  { to: '/units', label: 'משפחות', icon: Users },
  { to: '/visits', label: 'ביקורים', icon: CalendarDays },
]

/**
 * Navigation: persistent right sidebar (RTL) + top chrome matching Stitch mockups.
 * Family portal uses a separate minimal shell.
 */
export function AppShell() {
  const {
    currentUser,
    setRole,
    switchUser,
    toast,
    tasks,
    seenReplyIds,
  } = useApp()
  const [searchQuery, setSearchQuery] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifs, setNotifs] = useState<NotificationItem[]>([])
  const [profileOpen, setProfileOpen] = useState(false)
  const mobileSearchRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const location = useLocation()

  const onFamilyRoute =
    location.pathname.startsWith('/families') ||
    location.pathname.startsWith('/family')
  const isFamily = currentUser.role === 'family' || onFamilyRoute
  const isMolecule = currentUser.role === 'molecule'
  const allowCreate = canCreateTask(currentUser)
  const workNav = isMolecule ? moleculeWorkNav : matamWorkNav
  const moreNav = isMolecule ? [] : matamMoreNav
  const demoNav = isMolecule ? [] : matamDemoNav
  const mobilePrimaryNav = workNav
  const mobileMoreNav = [...moreNav, ...demoNav]
  const morePathActive = mobileMoreNav.some(
    (item) =>
      location.pathname === item.to ||
      location.pathname.startsWith(`${item.to}/`),
  )
  const scopedTasks =
    currentUser.role === 'matam'
      ? matamCaseloadTasks(currentUser, tasks)
      : visibleTasks(currentUser, tasks)
  const seenReplies = new Set(seenReplyIds)
  const mineGov = useMemo(
    () => (currentUser.role === 'molecule' ? visibleTasks(currentUser, tasks).filter((t) => isWaitingOnUser(t, currentUser.id)) : []),
    [currentUser, tasks],
  )
  const govMessages = useTaskMessages(mineGov, currentUser.id)
  const attentionCount = isMolecule
    ? mineGov.filter((task) => latestMessage(govMessages, task.id)?.authorId !== currentUser.id).length
    : scopedTasks.filter((task) => needsTreatment(task, { seenReplyIds: seenReplies })).length

  useEffect(() => {
    void fetchNotifications(currentUser.id).then(setNotifs)
  }, [currentUser.id])

  useEffect(() => {
    setMobileOpen(false)
    setMobileMoreOpen(false)
    setMobileSearchOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
    setSearchOpen(false)
    setSearchQuery('')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])

  useEffect(() => {
    if (!mobileSearchOpen) return
    mobileSearchRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileSearchOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileSearchOpen])

  useEffect(() => {
    if (morePathActive) setMobileMoreOpen(true)
  }, [morePathActive, mobileOpen])

  /*
   * Do NOT force role=family while on /families. That raced with "leave to
   * staff" (setRole(matam) while still on the family path) and immediately
   * re-applied family — trapping users in the families portal.
   * Enter/leave only via EnvSwitcher / explicit setRole + navigate.
   */

  /* Family users stay inside the families portal. Direct staff URLs do not render operational screens. */
  if (currentUser.role === 'family' && !onFamilyRoute) {
    return <Navigate to="/families" replace />
  }

  /* Family chrome lives in FamiliesShell (dedicated nav + three-column layouts). */
  if (isFamily) {
    return (
      <>
        <a href="#main-content" className="skip-link">
          דלג לתוכן הראשי
        </a>
        <Outlet />
      </>
    )
  }

  const unread = notifs.filter((n) => !n.read).length

  return (
    <div className="min-h-screen bg-cloud">
      <a href="#main-content" className="skip-link">
        דלג לתוכן הראשי
      </a>
      <header className="sticky top-0 z-40 border-b border-hairline bg-paper">
        <div className="flex h-16 items-center gap-2.5 px-3 sm:gap-4 sm:px-5 lg:gap-5 lg:px-6">
          <button
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-ink-navy transition-colors duration-200 hover:bg-soft-cyan lg:hidden"
            aria-label="תפריט"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>

          {/* Header mark on <lg; lg+ uses the sidebar plate so chrome stays airy */}
          <BrandLogo
            to="/"
            size="sm"
            className="min-w-0 lg:hidden"
            imgClassName="max-w-[10rem] sm:max-w-[12rem]"
          />

          <div className="relative mx-auto hidden min-w-0 w-full max-w-2xl flex-1 items-center gap-2.5 sm:flex">
            <div className="relative w-full min-w-0">
              <Search
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-gray"
                aria-hidden
              />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
                    setSearchOpen(false)
                  }
                  if (e.key === 'Escape') setSearchOpen(false)
                }}
                placeholder="חיפוש אדם, משפחה, משימה או מטרת שיקום…"
                className="h-11 border-hairline bg-pebble pe-10 text-[14px] text-ink-navy placeholder:text-slate-gray sm:h-10 sm:placeholder:tracking-normal"
                aria-label="חיפוש מרכזי"
              />
              {searchOpen && searchQuery.trim() && (
                <SearchPanel
                  query={searchQuery}
                  onPick={() => setSearchOpen(false)}
                />
              )}
            </div>
          </div>
          <div className="mx-auto min-w-0 flex-1 sm:hidden" aria-hidden />

          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-slate-gray transition-colors duration-200 hover:bg-soft-cyan sm:hidden"
              aria-label="חיפוש"
              aria-expanded={mobileSearchOpen}
              aria-controls="mobile-search"
              onClick={() => setMobileSearchOpen((open) => !open)}
            >
              <Search className="h-5 w-5" aria-hidden />
            </button>
            {allowCreate && !hidesFloatingAction(location.pathname) && (
              <Button
                size="sm"
                variant="outline"
                className="hidden sm:inline-flex"
                onClick={() => navigate('/tasks/new')}
              >
                <Plus className="h-4 w-4" aria-hidden />
                משימה חדשה
              </Button>
            )}

            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`התראות${unread ? `, ${unread} חדשות` : ''}`}
                aria-expanded={notifOpen}
                aria-haspopup="dialog"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell className="h-5 w-5" aria-hidden />
                {unread > 0 && (
                  <span
                    className="absolute start-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-paper"
                    aria-hidden
                  >
                    {unread}
                  </span>
                )}
              </Button>
              {unread > 0 && (
                <span className="sr-only" role="status" aria-atomic="true">
                  {unread} התראות שלא נקראו
                </span>
              )}
              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="התראות"
                  className="absolute end-0 top-12 z-50 -end-10 w-[min(20rem,90vw)] rounded-xl sm:end-0 border border-hairline bg-paper p-2 shadow-elevated motion-fade-in"
                >
                  <p className="px-2 py-1.5 text-[12px] font-semibold text-slate-gray">
                    התראות
                  </p>
                  {notifs.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={cn(
                        'block w-full cursor-pointer rounded-[10px] px-2.5 py-3 text-start transition-colors duration-200 hover:bg-pebble',
                        !n.read && 'bg-badge-bg/40',
                      )}
                      onClick={() => {
                        void markNotificationRead(n.id, currentUser.id)
                          .then(() =>
                            setNotifs((items) =>
                              items.map((item) =>
                                item.id === n.id ? { ...item, read: true } : item,
                              ),
                            ),
                          )
                          .catch(() => undefined)
                        if (n.href) navigate(n.href)
                        setNotifOpen(false)
                      }}
                    >
                      <div className="text-[14px] font-semibold">{n.title}</div>
                      <div className="text-[13px] text-slate-gray">{n.body}</div>
                      <div className="mt-0.5 text-[12px] text-slate-gray">{formatRelativeHe(n.createdAt)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                className="flex min-h-11 items-center gap-2 rounded-[10px] px-1.5 py-1 transition-colors duration-200 hover:bg-pebble sm:min-h-0"
                onClick={() => setProfileOpen((v) => !v)}
                aria-label="פרופיל והחלפת תפקיד"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-navy text-[12px] font-semibold text-paper">
                  {currentUser.avatarInitials}
                </span>
                <span className="hidden text-start lg:block">
                  <span className="block text-[13px] font-semibold leading-tight">
                    {currentUser.name}
                  </span>
                  <span className="block text-[11px] text-slate-gray">
                    {currentUser.title}
                  </span>
                </span>
              </button>
              {profileOpen && (
                <div
                  role="menu"
                  aria-label="החלפת משתמש"
                  className="absolute end-0 top-12 z-50 w-72 rounded-xl border border-hairline bg-paper p-2 shadow-elevated motion-fade-in"
                >
                  <p className="px-2 py-1.5 text-[12px] font-semibold text-slate-gray">
                    החלפת משתמש / תפקיד (דמה)
                  </p>
                  {users
                    .filter((u) => u.role !== 'family')
                    .map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        role="menuitem"
                        className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-3 text-start transition-colors duration-200 hover:bg-pebble"
                        onClick={() => {
                          flushSync(() => switchUser(u.id))
                          if (u.role === 'molecule') navigate('/molecule')
                          else navigate('/')
                        }}
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pebble text-[11px] font-semibold">
                          {u.avatarInitials}
                        </span>
                        <span>
                          <span className="block text-[13px] font-semibold">
                            {u.name}
                          </span>
                          <span className="block text-[11px] text-slate-gray">
                            {u.title}
                          </span>
                        </span>
                      </button>
                    ))}
                  <button
                    type="button"
                    role="menuitem"
                    className="mt-1 w-full cursor-pointer rounded-[10px] px-2.5 py-3 text-start text-[13px] font-medium text-signal-blue transition-colors duration-200 hover:bg-pebble"
                    onClick={() => {
                      flushSync(() => setRole('family'))
                      navigate('/families')
                    }}
                  >
                    מעבר לפורטל משפחות
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {mobileSearchOpen && (
          <div
            id="mobile-search"
            className="flex items-center gap-2 border-t border-hairline px-3 py-2 sm:hidden"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-gray"
                aria-hidden
              />
              <Input
                ref={mobileSearchRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
                    setMobileSearchOpen(false)
                  }
                }}
                placeholder="חיפוש אדם, משפחה, משימה או מטרת שיקום…"
                className="h-11 border-hairline bg-pebble pe-10 text-[14px] text-ink-navy placeholder:text-slate-gray"
                aria-label="חיפוש מרכזי"
              />
              {searchQuery.trim() && <SearchPanel query={searchQuery} onPick={() => setMobileSearchOpen(false)} />}
            </div>
            <button
              type="button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-slate-gray hover:bg-soft-cyan"
              aria-label="סגירת חיפוש"
              onClick={() => setMobileSearchOpen(false)}
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-[264px] shrink-0 flex-col bg-ink-navy lg:flex">
          <div className="border-b border-paper/15 px-3.5 py-3">
            <BrandLogo
              to="/"
              size="md"
              surface="plate"
              className="w-full justify-center"
              imgClassName="max-w-full"
            />
          </div>
          <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-3" aria-label="ניווט ראשי">
            {workNav.map((item) => (
              <SideNavLink key={item.to} item={item} attentionCount={attentionCount} />
            ))}
            {moreNav.length > 0 && (
              <>
                <p className="mt-3 px-3 pb-1 text-[11px] font-semibold text-paper/60">כלים ומידע</p>
                {moreNav.map((item) => (
                  <SideNavLink key={item.to} item={item} attentionCount={attentionCount} />
                ))}
              </>
            )}
            {demoNav.length > 0 && (
              <>
                <p className="mt-3 px-3 pb-1 text-[11px] font-semibold text-paper/60">כלי הדגמה</p>
                {demoNav.map((item) => (
                  <SideNavLink key={item.to} item={item} attentionCount={attentionCount} />
                ))}
              </>
            )}
          </nav>

          <div className="border-t border-paper/20 p-3">
            <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-paper/70">
              החלפת סביבה
            </p>
            <EnvSwitcher onDark />
            <p className="mt-2 px-1 text-[11px] text-paper/60">
              סביבת הדגמה · נתונים בדויים
            </p>
          </div>
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" id="mobile-nav">
            <button
              type="button"
              className="absolute inset-0 bg-ink-navy/45"
              aria-label="סגור תפריט"
              onClick={() => setMobileOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="תפריט ניווט"
              className="absolute inset-y-0 start-0 flex w-[min(20rem,88vw)] flex-col border-e border-paper/15 bg-ink-navy shadow-elevated motion-fade-in"
            >
              <div className="flex items-center justify-between gap-3 border-b border-paper/20 px-4 py-5">
                <BrandLogo
                  to="/"
                  size="md"
                  surface="plate"
                  imgClassName="max-w-[12rem]"
                />
                <button
                  type="button"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-paper hover:bg-paper/10"
                  onClick={() => setMobileOpen(false)}
                  aria-label="סגור"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
              <nav
                className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-4 pt-5"
                aria-label="ניווט ראשי"
              >
                {mobilePrimaryNav.map((item) => (
                  <MobileNavItem
                    key={item.to}
                    item={item}
                    attentionCount={attentionCount}
                  />
                ))}
                {mobileMoreNav.length > 0 && (
                  <div className="mt-2 border-t border-paper/15 pt-2">
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-[13px] font-medium text-paper/75 transition-colors duration-200 hover:bg-paper/10 hover:text-paper"
                      aria-expanded={mobileMoreOpen}
                      onClick={() => setMobileMoreOpen((v) => !v)}
                    >
                      <span>כלים נוספים</span>
                      <span className="text-[11px] text-paper/55">
                        {mobileMoreOpen ? 'הסתרה' : `${mobileMoreNav.length}`}
                      </span>
                    </button>
                    {mobileMoreOpen &&
                      mobileMoreNav.map((item) => (
                        <MobileNavItem
                          key={item.to}
                          item={item}
                          attentionCount={attentionCount}
                        />
                      ))}
                  </div>
                )}
                {allowCreate && (
                  <Button
                    className="mt-3 min-h-11"
                    onClick={() => navigate('/tasks/new')}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    משימה חדשה
                  </Button>
                )}
              </nav>

              <div className="border-t border-paper/20 p-4">
                <p className="mb-2.5 px-1 text-[11px] font-semibold tracking-wide text-paper/70">
                  החלפת סביבה
                </p>
                <EnvSwitcher
                  onDark
                  onAfterSwitch={() => setMobileOpen(false)}
                />
              </div>
            </div>
          </div>
        )}

        <main id="main-content" className="min-w-0 flex-1 px-4 py-5 pb-20 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
          <Outlet />
        </main>
      </div>

      {allowCreate && !hidesFloatingAction(location.pathname) && (
        <button
          type="button"
          className="fixed bottom-5 start-5 z-30 flex h-14 w-14 items-center justify-center rounded-[12px] bg-gold text-ink-navy shadow-button transition-colors duration-200 hover:bg-gold-hover sm:hidden"
          aria-label="משימה חדשה"
          onClick={() => navigate('/tasks/new')}
        >
          <Plus className="h-6 w-6" aria-hidden />
        </button>
      )}

      {toast && <Toast message={toast} />}
    </div>
  )
}

function hidesFloatingAction(pathname: string) {
  return (
    pathname === '/' ||
    pathname === '/tasks' ||
    pathname.startsWith('/tasks/') ||
    pathname === '/units' ||
    pathname.startsWith('/units/') ||
    pathname.startsWith('/rehab/goals/') ||
    pathname === '/follow-up' ||
    pathname === '/visits' ||
    pathname === '/visits/new' ||
    pathname === '/molecule'
  )
}

function SideNavLink({
  item,
  attentionCount,
}: {
  item: (typeof matamNav)[number]
  attentionCount: number
}) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/' || item.to === '/molecule'}
      className={({ isActive }) =>
        cn(
          'flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] font-medium text-paper/90 transition-colors duration-150 hover:bg-paper/10 hover:text-paper',
          isActive && 'bg-dusk-blue text-ink-navy hover:bg-dusk-blue hover:text-ink-navy',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon
            className={cn(
              'h-4 w-4 shrink-0',
              isActive ? 'text-ink-navy' : 'text-paper/80',
            )}
            aria-hidden
          />
          <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
          {'badgeKey' in item && item.badgeKey === 'tasks' && attentionCount > 0 && (
            <span
              className={cn(
                'rounded-full px-1.5 text-[11px] font-bold whitespace-nowrap',
                isActive ? 'bg-ink-navy/15 text-ink-navy' : 'bg-gold text-ink-navy',
              )}
            >
              {attentionCount}
              <span className="sr-only"> משימות דורשות טיפול</span>
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

function MobileNavItem({
  item,
  attentionCount,
}: {
  item: (typeof matamNav)[number]
  attentionCount: number
}) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/' || item.to === '/molecule'}
      className={({ isActive }) =>
        cn(
          'flex min-h-12 items-center gap-3 rounded-[10px] px-3 py-3 text-[14px] font-medium transition-colors duration-200',
          isActive
            ? 'bg-dusk-blue text-ink-navy'
            : 'text-paper/90 hover:bg-paper/10 hover:text-paper',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon
            className={cn(
              'h-5 w-5 shrink-0',
              isActive ? 'text-ink-navy' : 'text-paper/75',
            )}
            aria-hidden
          />
          <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
          {'badgeKey' in item &&
            item.badgeKey === 'tasks' &&
            attentionCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px] font-bold whitespace-nowrap',
                  isActive
                    ? 'bg-ink-navy/15 text-ink-navy'
                    : 'bg-gold text-ink-navy',
                )}
              >
                {attentionCount}
                <span className="sr-only"> משימות דורשות טיפול</span>
              </span>
            )}
        </>
      )}
    </NavLink>
  )
}

function SearchPanel({
  query,
  onPick,
}: {
  query: string
  onPick: () => void
}) {
  const { currentUser, tasks } = useApp()
  const results = searchPortal(currentUser, query, tasks)
  const empty =
    results.units.length + results.people.length + results.tasks.length + results.goals.length === 0
  return (
    <div
      role="listbox"
      aria-label="תוצאות חיפוש"
      className="absolute inset-x-0 top-12 z-50 max-h-80 overflow-y-auto rounded-xl border border-hairline bg-paper p-2 shadow-elevated"
    >
      {empty ? (
        <p className="px-2 py-3 text-[13px] text-slate-gray">לא נמצאו תוצאות</p>
      ) : (
        <>
          {results.people.map(({ unit, member }) => (
            <Link
              key={member.id}
              to={`/units/${unit.id}/people/${member.id}`}
              onClick={onPick}
              className="block rounded-[10px] px-2.5 py-2 text-[13px] hover:bg-soft-cyan"
            >
              {member.name} · משפחת {unit.familyName}
            </Link>
          ))}
          {results.units.map((unit) => (
            <Link
              key={unit.id}
              to={`/units/${unit.id}`}
              onClick={onPick}
              className="block rounded-[10px] px-2.5 py-2 text-[13px] hover:bg-soft-cyan"
            >
              משפחת {unit.familyName}
            </Link>
          ))}
          {results.goals.map(({ member, goal }) => (
            <Link key={goal.id} to={`/rehab/goals/${goal.id}`} onClick={onPick} className="block rounded-[10px] px-2.5 py-2 text-[13px] hover:bg-soft-cyan">
              שיקום · {goal.nameHe} · {member.name}
            </Link>
          ))}
          {results.tasks.map((task) => (
            <Link
              key={task.id}
              to={`/tasks/${task.id}`}
              onClick={onPick}
              className="block rounded-[10px] px-2.5 py-2 text-[13px] hover:bg-soft-cyan"
            >
              {task.number} · {task.title}
            </Link>
          ))}
        </>
      )}
      <Link
        to={`/search?q=${encodeURIComponent(query.trim())}`}
        onClick={onPick}
        className="mt-1 block px-2.5 py-2 text-[12px] font-semibold text-signal-blue"
      >
        כל התוצאות
      </Link>
    </div>
  )
}

function Toast({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed inset-x-0 bottom-6 z-[90] mx-auto w-max max-w-[90vw] rounded-[10px] bg-ink-navy px-4 py-2.5 text-[14px] font-medium text-paper shadow-elevated motion-fade-in"
    >
      {message}
    </div>
  )
}
