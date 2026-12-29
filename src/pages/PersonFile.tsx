import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { ActivityFeed, Columns, Empty, GoalRow, MoreLink, PageHeader, PhoneLink, Proposal, Section, Tabs, VisitRow, WorkRow, Pending } from '@/components/work/WorkUi'
import { getUnit, getUser, programs } from '@/data/mock'
import { canCreateTask, canRecordVisit, canViewUnit, visibleTasks } from '@/lib/access'
import { canWriteRehabMember, resolveActorFromPortalUser } from '@/lib/rehab-workflow/store'
import { isTerminalTask } from '@/lib/task-queue'
import { cn, formatDateHe } from '@/lib/utils'
import { buildActivity, byUrgency, goalSummary, goalsFor, latestMessage, splitVisits, useTaskMessages, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import { observationKindLabelHe, stageStatusLabelHe } from '@/types/rehab-workflow'

type Tab = 'snapshot' | 'tasks' | 'rehab' | 'visits' | 'benefits'
const TABS: Tab[] = ['snapshot', 'tasks', 'rehab', 'visits', 'benefits']
const unitProgramLabel = { interested: 'המשפחה מתעניינת', hesitant: 'המשפחה מתלבטת', declined: 'המשפחה ויתרה' }

export function PersonFile() {
  const { unitId, memberId } = useParams()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab
  const tab: Tab = TABS.includes(requested) ? requested : 'snapshot'
  const { currentUser, tasks, refreshTasks } = useApp()
  const unit = unitId ? getUnit(unitId) : undefined
  const member = unit?.members.find((item) => item.id === memberId)
  const allowed = Boolean(unitId && canViewUnit(currentUser, unitId))

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const personTasks = useMemo(
    () => (unitId && memberId ? visibleTasks(currentUser, tasks.filter((t) => t.unitId === unitId && t.memberId === memberId)) : []),
    [tasks, unitId, memberId, currentUser],
  )
  const messages = useTaskMessages(personTasks, currentUser.id)
  const loaded = useVisits(allowed && unitId ? [unitId] : [], currentUser.id)

  if (!allowed) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">התיק לא נמצא או שאינו משויך אליך.</p>
        <Link to="/units" className="mt-3 inline-flex text-signal-blue hover:underline">חזרה לרשימה</Link>
      </Panel>
    )
  }
  if (!unit || !member) return <p className="text-slate-gray">האדם לא נמצא בתיק.</p>

  const isMatam = currentUser.role === 'matam'
  const visits = loaded.visits.filter((v) => v.memberId === member.id || v.participantMemberIds?.includes(member.id))
  const { planned, past } = splitVisits(visits)
  const open = byUrgency(personTasks.filter((t) => !isTerminalTask(t)))
  const done = personTasks.filter(isTerminalTask)
  const goals = goalsFor(member.id, currentUser).map((g) => goalSummary(g, currentUser))
  const activeGoals = goals.filter((g) => g.goal.mgmtStatus === 'active')
  const activity = buildActivity({ tasks: personTasks, messages, visits, goals })
  const canAddGoal = canWriteRehabMember(resolveActorFromPortalUser(currentUser), member.id)
  const addGoalHref = `/units/${unit.id}?tab=rehab&memberId=${member.id}`
  const setTab = (next: Tab) => setParams({ tab: next })

  const personalPrograms = programs.flatMap((program) => {
    const participant = program.participants?.find((item) => item.memberId === member.id)
    return participant ? [{ program, status: participant.status ?? 'טרם נרשמה השתתפות' }] : []
  })
  const unitPrograms = programs.flatMap((program) => {
    const s = program.unitStatuses?.find((item) => item.unitId === unit.id)
    return s ? [{ program, status: unitProgramLabel[s.status] }] : []
  })
  const benefit = programs.find((program) => program.kind === 'benefit')
  const others = unit.members.filter((m) => m.id !== member.id)

  const taskRow = (task: (typeof open)[number]) => (
    <WorkRow key={task.id} task={task} hideSubject message={latestMessage(messages, task.id)} />
  )

  return (
    <div className="page-stack">
      <div>
        <PageHeader
          crumbs={[{ label: isMatam ? 'יחידות טיפול' : 'משפחות', to: '/units' }, { label: `משפחת ${unit.familyName}`, to: `/units/${unit.id}` }, { label: member.name }]}
          title={member.name}
          lede={
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{member.relation} · {unit.region}</span>
              <PhoneLink phone={member.phone} />
              <span>מת״ם: {getUser(unit.matamId)?.name}</span>
            </div>
          }
          actions={
            isMatam ? (
              <>
                {canCreateTask(currentUser) && (
                  <Button asChild><Link to={`/tasks/new?unitId=${unit.id}&memberId=${member.id}`}>משימה חדשה</Link></Button>
                )}
                {canRecordVisit(currentUser) && (
                  <Button asChild variant="outline"><Link to={`/visits/new?unitId=${unit.id}&memberId=${member.id}`}>תיעוד ביקור</Link></Button>
                )}
              </>
            ) : undefined
          }
        />
        <div className="mt-3">
          <Tabs
            label="חלקי התיק האישי"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'snapshot', label: 'תמונת מצב' },
              { id: 'tasks', label: 'משימות', count: open.length },
              { id: 'rehab', label: 'שיקום', count: activeGoals.length },
              { id: 'visits', label: 'ביקורים', count: visits.length },
              { id: 'benefits', label: 'תוכניות והטבות' },
            ]}
          />
        </div>
      </div>

      {!isMatam && (
        <Pending>
          {{
            snapshot: 'היקף המידע לנציג: פרטי האדם, מספר הטלפון, הביקורים, השיקום ובני המשפחה.',
            tasks: 'היקף המידע לנציג: רק משימות שבהן הנציג משתתף.',
            rehab: 'היקף המידע לנציג: מטרות השיקום והשלבים, ללא עדכונים פנימיים.',
            visits: 'היקף המידע לנציג: כל ביקורי האדם והסיכומים שלהם.',
            benefits: 'היקף המידע לנציג: השתתפות בתוכניות.',
          }[tab]}
        </Pending>
      )}

      {loaded.error && <p className="text-[13px] text-danger" role="alert">{loaded.error}</p>}

      {tab === 'snapshot' && (
        <Columns
          main={
            <>
              <Section title="משימות פתוחות" count={open.length} action={open.length > 4 ? <MoreLink onClick={() => setTab('tasks')}>הכול</MoreLink> : undefined}>
                {open.length === 0 ? <Empty>אין משימות פתוחות</Empty> : open.slice(0, 4).map((task) => <WorkRow key={task.id} task={task} hideSubject />)}
              </Section>
              <Section
                title="שיקום"
                pending={!isMatam && 'צפייה של נציג בשיקום'}
                action={canAddGoal && activeGoals.length === 0 ? <MoreLink to={addGoalHref}>הוספת מטרה</MoreLink> : undefined}
              >
                {activeGoals.length === 0 ? <Empty>אין מטרת שיקום פעילה</Empty> : activeGoals.map((g) => <GoalRow key={g.goal.id} summary={g} />)}
              </Section>
              <Section title="רצף הטיפול">
                <ActivityFeed items={activity} />
              </Section>
            </>
          }
          side={
            <>
              <Section title="ביקורים" pending={!isMatam && 'צפייה של נציג בביקורים'} action={visits.length > 0 ? <MoreLink onClick={() => setTab('visits')}>הכול</MoreLink> : undefined}>
                {visits.length === 0 ? <Empty>אין ביקורים מתועדים</Empty> : [...planned.slice(0, 1), ...past.slice(0, 1)].map((v) => <VisitRow key={v.id} visit={v} hidePerson />)}
              </Section>
              {others.length > 0 && (
                <Section title={`בני משפחת ${unit.familyName}`}>
                  {others.map((m) => (
                    <Link key={m.id} to={`/units/${unit.id}/people/${m.id}`} className="flex justify-between gap-2 px-4 py-3 text-[14px] hover:bg-soft-cyan sm:px-5">
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-[13px] text-slate-gray">{m.relation}</span>
                    </Link>
                  ))}
                </Section>
              )}
            </>
          }
        />
      )}

      {tab === 'tasks' && (
        <>
          <Section title="פתוחות" count={open.length}>
            {open.length === 0 ? <Empty>אין משימות פתוחות</Empty> : open.map(taskRow)}
          </Section>
          {done.length > 0 && <Section title="הושלמו" count={done.length}>{done.map(taskRow)}</Section>}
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

      {tab === 'rehab' && (
        <>
          {canAddGoal && (
            <div><Button asChild variant="outline"><Link to={addGoalHref}>הוספת מטרת שיקום</Link></Button></div>
          )}
          {goals.length === 0 && <Panel><p className="text-[14px] text-slate-gray">אין מטרות שיקום בתיק</p></Panel>}
          {goals.map((g) => {
            const ids = new Set(g.stages.map((s) => s.id))
            const linked = personTasks.filter((t) => [t.rehabPrimaryStageId, ...(t.rehabSecondaryStageIds ?? [])].some((id) => id && ids.has(id)))
            return (
              <Section
                key={g.goal.id}
                title={g.goal.nameHe}
                hint={`אחראי: ${g.goal.ownerNameHe ?? 'לא צוין'} · הושלמו ${g.progress.completed} מתוך ${g.progress.total} שלבים${g.goal.targetDate ? ` · יעד ${formatDateHe(g.goal.targetDate)}` : ''}`}
                action={<MoreLink to={g.href}>פתיחה</MoreLink>}
                padded
              >
                <div className="grid gap-6 lg:grid-cols-2">
                  <ol className="space-y-1">
                    {g.stages.map((stage) => {
                      const complete = stage.status === 'completed'
                      const now = stage.id === g.current?.id
                      return (
                        <li key={stage.id}>
                          <Link to={`/rehab/goals/${g.goal.id}?stage=${stage.id}`} className={cn('flex min-h-10 items-center gap-3 rounded-lg px-2 py-1.5 text-[14px] hover:bg-soft-cyan', now && 'bg-gold-wash font-semibold')}>
                            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px]', complete ? 'bg-success text-paper' : now ? 'bg-gold' : 'bg-pebble text-slate-gray')}>
                              {complete ? <Check className="h-3.5 w-3.5" aria-hidden /> : stage.seq}
                            </span>
                            <span className="flex-1">{stage.nameHe}</span>
                            <span className="text-[12px] font-normal text-slate-gray">{stageStatusLabelHe[stage.status]}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ol>
                  <div className="space-y-4">
                    <div>
                      <h3 className="mb-2 text-[14px] font-semibold">עדכונים אחרונים</h3>
                      {g.observations.length === 0 ? (
                        <p className="text-[13px] text-slate-gray">אין עדכונים להצגה</p>
                      ) : (
                        <ul className="space-y-3">
                          {[...(g.blocker ? [g.blocker] : []), ...g.observations.filter((o) => o.id !== g.blocker?.id)].slice(0, 3).sort((a, b) => g.observations.indexOf(a) - g.observations.indexOf(b)).map((o) => (
                            <li key={o.id} className="text-[14px] leading-relaxed">
                              <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[12px] text-slate-gray">
                                <Badge tone={o.kind === 'blocker' ? 'danger' : 'muted'}>{observationKindLabelHe[o.kind]}</Badge>
                                {o.authorNameHe} · {formatDateHe(o.observedAt)}
                              </div>
                              {o.bodyHe}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {linked.length > 0 && (
                      <div>
                        <h3 className="mb-1 text-[14px] font-semibold">משימות קשורות</h3>
                        {linked.map((t) => (
                          <Link key={t.id} to={`/tasks/${t.id}`} className="block py-0.5 text-[14px] text-signal-blue hover:underline">{t.title}</Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Section>
            )
          })}
        </>
      )}

      {tab === 'benefits' && (
        <>
          <Section title="תוכניות" pending={isMatam && 'הכללת תוכניות והשתתפות בפורטל'}>
            {[...personalPrograms, ...unitPrograms].length === 0 ? (
              <Empty>אין רישום לתוכניות</Empty>
            ) : (
              [...personalPrograms, ...unitPrograms].map(({ program, status }) => (
                <div key={program.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                  <div>
                    {isMatam ? (
                      <Link to="/programs" className="text-[14px] font-semibold text-signal-blue hover:underline">{program.title}</Link>
                    ) : (
                      <span className="text-[14px] font-semibold">{program.title}</span>
                    )}
                    <p className="text-[13px] text-slate-gray">{[program.kindLabel, program.dateLabel, program.location].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Badge tone="muted" className="text-[12px]">{status}</Badge>
                </div>
              ))
            )}
          </Section>
          {isMatam && benefit && (
            <Proposal title="זכאויות והטבות אישיות" note="דוגמה להמחשה בלבד. הנתונים כאן אינם חלק מהתיק.">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-paper px-4 py-3 text-[14px]">
                <div>
                  <div className="font-semibold">{benefit.title}</div>
                  <div className="text-[13px] text-slate-gray">{benefit.amountLabel} · גורם מטפל: {benefit.support}</div>
                </div>
                <Badge tone="warning" className="text-[12px]">זכאות בבדיקה</Badge>
              </div>
            </Proposal>
          )}
        </>
      )}
    </div>
  )
}
