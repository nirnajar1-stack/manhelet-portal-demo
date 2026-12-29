import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MemberRehabPanel } from '@/components/rehab/MemberRehabPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { ActivityFeed, Columns, Empty, GoalRow, MoreLink, PageHeader, PhoneLink, Section, Tabs, VisitRow, WorkRow, Pending } from '@/components/work/WorkUi'
import { fetchUnitExtras } from '@/api/stubs'
import { getUnit, getUser } from '@/data/mock'
import { canCreateTask, canRecordVisit, canViewUnit, visibleTasks } from '@/lib/access'
import { isTerminalTask } from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import { buildActivity, byUrgency, countHe, goalSummary, goalsFor, latestMessage, overdueCount, splitVisits, useTaskMessages, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { DocumentItem } from '@/types'

type Tab = 'overview' | 'tasks' | 'rehab' | 'visits' | 'docs'
const TABS: Tab[] = ['overview', 'tasks', 'rehab', 'visits', 'docs']

export function UnitCase() {
  const { unitId } = useParams()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab
  const tab: Tab = TABS.includes(requested) ? requested : 'overview'
  const unit = unitId ? getUnit(unitId) : undefined
  const { tasks, refreshTasks, currentUser } = useApp()
  const navigate = useNavigate()
  const [docs, setDocs] = useState<DocumentItem[]>([])
  const allowed = unitId ? canViewUnit(currentUser, unitId) : false

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  useEffect(() => {
    if (params.get('action') !== 'visit' || !unitId) return
    const next = new URLSearchParams({ unitId })
    for (const key of ['memberId', 'rehabStageId', 'affiliation']) {
      const value = params.get(key)
      if (value) next.set(key, value)
    }
    navigate(`/visits/new?${next.toString()}`, { replace: true })
  }, [params, unitId, navigate])

  useEffect(() => {
    if (!unitId || !allowed) return
    void fetchUnitExtras(unitId, currentUser.id).then((x) => setDocs(x.documents)).catch(() => setDocs([]))
  }, [unitId, allowed, currentUser.id])

  const unitTasks = useMemo(
    () => (unitId ? visibleTasks(currentUser, tasks.filter((t) => t.unitId === unitId)) : []),
    [tasks, unitId, currentUser],
  )
  const messages = useTaskMessages(unitTasks, currentUser.id)
  const { visits } = useVisits(allowed && unitId ? [unitId] : [], currentUser.id)

  if (!allowed || !unit) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">התיק לא נמצא או שאינו משויך אליך.</p>
        <Link to="/units" className="mt-3 inline-flex text-signal-blue hover:underline">חזרה לרשימה</Link>
      </Panel>
    )
  }

  const isMatam = currentUser.role === 'matam'
  const setTab = (next: Tab) => setParams({ tab: next })
  const open = byUrgency(unitTasks.filter((t) => !isTerminalTask(t)))
  const done = unitTasks.filter(isTerminalTask)
  const late = overdueCount(open)
  const goals = unit.members.flatMap((m) => goalsFor(m.id, currentUser).map((g) => goalSummary(g, currentUser)))
  const activeGoals = goals.filter((g) => g.goal.mgmtStatus === 'active')
  const { planned, past } = splitVisits(visits)
  const activity = buildActivity({ tasks: unitTasks, messages, visits, goals, showPerson: true })
  const teamIds = [...new Set([unit.matamId, ...open.flatMap((t) => [t.ownerId, ...t.participantIds, ...t.waitingOnIds])])]
  const row = (task: (typeof open)[number]) => <WorkRow key={task.id} task={task} message={latestMessage(messages, task.id)} />

  return (
    <div className="page-stack">
      <div>
        <PageHeader
          crumbs={[{ label: isMatam ? 'יחידות טיפול' : 'משפחות', to: '/units' }, { label: `משפחת ${unit.familyName}` }]}
          title={`משפחת ${unit.familyName}`}
          badges={
            <>
              <Badge tone="muted" className="text-[12px]">{unit.region}</Badge>
              {late > 0 && <Badge tone="danger" className="text-[12px]">{countHe(late, 'משימה אחת באיחור', 'משימות באיחור')}</Badge>}
            </>
          }
          lede={unit.summary}
          actions={
            isMatam ? (
              <>
                {canCreateTask(currentUser) && <Button asChild><Link to={`/tasks/new?unitId=${unit.id}`}>משימה חדשה</Link></Button>}
                {canRecordVisit(currentUser) && <Button asChild variant="outline"><Link to={`/visits/new?unitId=${unit.id}`}>תיעוד ביקור</Link></Button>}
              </>
            ) : undefined
          }
        />
        <div className="mt-3">
          <Tabs
            label="חלקי תיק המשפחה"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'תמונת מצב' },
              { id: 'tasks', label: 'משימות', count: open.length },
              { id: 'rehab', label: 'שיקום', count: activeGoals.length },
              { id: 'visits', label: 'ביקורים', count: visits.length },
              { id: 'docs', label: 'מסמכים' },
            ]}
          />
        </div>
      </div>

      {!isMatam && (
        <Pending>
          {{
            overview: 'היקף המידע לנציג: פרטי התיק, כל בני המשפחה, מספרי הטלפון, הביקורים והשיקום.',
            tasks: 'היקף המידע לנציג: רק משימות שבהן הנציג משתתף.',
            rehab: 'היקף המידע לנציג: מטרות השיקום של כל בני המשפחה, ללא עדכונים פנימיים.',
            visits: 'היקף המידע לנציג: כל ביקורי המשפחה והסיכומים שלהם.',
            docs: 'היקף המידע לנציג: כל מסמכי התיק.',
          }[tab]}
        </Pending>
      )}

      {tab === 'overview' && (
        <section aria-label="בני המשפחה" className="grid gap-3 sm:grid-cols-2">
          {unit.members.map((m) => {
            const mine = open.filter((t) => t.memberId === m.id)
            const memberLate = overdueCount(mine)
            const memberGoals = activeGoals.filter((g) => g.goal.portalMemberId === m.id).length
            return (
              <div key={m.id} className="flex items-center gap-3 rounded-xl border border-hairline bg-paper px-4 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-navy font-semibold text-paper" aria-hidden>{m.name[0]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <Link to={`/units/${unit.id}/people/${m.id}`} className="text-[15px] font-semibold text-signal-blue hover:underline">{m.name}</Link>
                    <span className="text-[13px] text-slate-gray">{m.relation}</span>
                  </div>
                  <p className="text-[13px] text-slate-gray">
                    {mine.length ? countHe(mine.length, 'משימה פתוחה אחת', 'משימות פתוחות') : 'אין משימות פתוחות'}
                    {memberLate > 0 && <span className="font-semibold text-danger"> ({memberLate} באיחור)</span>}
                    {memberGoals > 0 && ` · ${countHe(memberGoals, 'מטרת שיקום אחת', 'מטרות שיקום')}`}
                  </p>
                  <p className="text-[13px] sm:hidden"><PhoneLink phone={m.phone} /></p>
                </div>
                <span className="hidden text-[13px] sm:block"><PhoneLink phone={m.phone} /></span>
              </div>
            )
          })}
        </section>
      )}

      {tab === 'overview' && (
        <Columns
          main={
            <>
              <Section title={isMatam ? 'משימות פתוחות' : 'המשימות שלי במשפחה'} count={open.length} action={open.length > 5 ? <MoreLink onClick={() => setTab('tasks')}>הכול</MoreLink> : undefined}>
                {open.length === 0 ? <Empty>אין משימות פתוחות</Empty> : open.slice(0, 5).map((task) => <WorkRow key={task.id} task={task} />)}
              </Section>
              <Section title="שיקום" pending={!isMatam && 'צפייה של נציג בשיקום'} action={<MoreLink onClick={() => setTab('rehab')}>לכל המטרות</MoreLink>}>
                {activeGoals.length === 0 ? <Empty>אין מטרות שיקום פעילות</Empty> : activeGoals.map((g) => <GoalRow key={g.goal.id} summary={g} showPerson />)}
              </Section>
              <Section title="רצף הטיפול">
                <ActivityFeed items={activity} />
              </Section>
            </>
          }
          side={
            <>
              <Section title="ביקורים" pending={!isMatam && 'צפייה של נציג בביקורים'} action={visits.length > 0 ? <MoreLink onClick={() => setTab('visits')}>הכול</MoreLink> : undefined}>
                {visits.length === 0 ? <Empty>אין ביקורים מתועדים</Empty> : [...planned.slice(0, 1), ...past.slice(0, 1)].map((v) => <VisitRow key={v.id} visit={v} />)}
              </Section>
              <Section title="גורמי טיפול" padded>
                <ul className="space-y-2.5 text-[13px]">
                  {teamIds.map((id) => {
                    const user = getUser(id)
                    if (!user) return null
                    const pending = open.filter((t) => t.waitingOnIds.includes(id)).length
                    return (
                      <li key={id}>
                        <div className="text-[14px] font-semibold">{user.name}</div>
                        <div className="text-slate-gray">
                          {id === unit.matamId ? 'מת״ם אחראי' : user.role === 'molecule' ? user.org : user.title}
                          {pending > 0 && ` · ${countHe(pending, 'משימה אחת ממתינה', 'משימות ממתינות')} למענה`}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Section>
            </>
          }
        />
      )}

      {tab === 'tasks' && (
        <>
          <Section title="פתוחות" count={open.length}>
            {open.length === 0 ? <Empty>אין משימות פתוחות</Empty> : open.map(row)}
          </Section>
          {done.length > 0 && <Section title="הושלמו" count={done.length}>{done.map(row)}</Section>}
        </>
      )}

      {tab === 'visits' && (
        <>
          {planned.length > 0 && <Section title="מתוכננים" count={planned.length}>{planned.map((v) => <VisitRow key={v.id} visit={v} />)}</Section>}
          <Section title="התקיימו" count={past.length}>
            {past.length === 0 ? <Empty>אין ביקורים מתועדים</Empty> : past.map((v) => <VisitRow key={v.id} visit={v} />)}
          </Section>
        </>
      )}

      {tab === 'rehab' && <MemberRehabPanel unitId={unit.id} members={unit.members} initialMemberId={params.get('memberId') ?? undefined} />}

      {tab === 'docs' && (
        <Section title="מסמכים בתיק" pending={isMatam && 'הכללת מסמכים בפורטל'}>
          {docs.length === 0 ? (
            <Empty>אין מסמכים</Empty>
          ) : (
            docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div>
                  <div className="text-[14px] font-medium">{d.name.replace(/\.[a-z]+$/i, '')}</div>
                  <div className="text-[12px] text-slate-gray">{d.kind} · {d.name.split('.').at(-1)?.toUpperCase()}</div>
                </div>
                <span className="text-[13px] text-slate-gray">{formatDateHe(d.updatedAt)}</span>
              </div>
            ))
          )}
        </Section>
      )}
    </div>
  )
}
