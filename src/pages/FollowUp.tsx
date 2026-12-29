import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Columns, Empty, GoalRow, MoreLink, PageHeader, Proposal, ProposalAction, Section, Tabs, WorkRow } from '@/components/work/WorkUi'
import { getUser } from '@/data/mock'
import { matamCaseloadTasks, visibleUnits } from '@/lib/access'
import { compareTasks, isOverdue, isTerminalTask, todayIso } from '@/lib/task-queue'
import { cn, formatDateHe } from '@/lib/utils'
import { countHe, dayLabel, daysFromToday, daysHe, goalSummary, goalsFor, isHeld, latestMessage, overdueCount, splitVisits, subjectLabel, timeOf, useTaskMessages, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

const byDue = (tasks: Task[]) => [...tasks].sort((a, b) => compareTasks(a, b, 'due', 'asc'))
const idleDays = (iso: string) => Math.max(0, -daysFromToday(todayIso(new Date(iso))))

export function FollowUp() {
  const { currentUser, tasks, refreshTasks } = useApp()
  const [tab, setTab] = useState<'watch' | 'proposals'>('watch')

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const open = useMemo(() => matamCaseloadTasks(currentUser, tasks).filter((t) => !isTerminalTask(t)), [currentUser, tasks])
  const messages = useTaskMessages(open, currentUser.id)
  const { visits } = useVisits(units.map((u) => u.id), currentUser.id)

  if (currentUser.role === 'molecule') return <Navigate to="/molecule" replace />

  const waiting = open.filter((t) => t.waitingOnIds.some((id) => id !== currentUser.id))
  const parties = [...new Set(waiting.flatMap((t) => t.waitingOnIds))]
    .filter((id) => id !== currentUser.id)
    .map((id) => {
      const list = byDue(waiting.filter((t) => t.waitingOnIds.includes(id)))
      return { id, user: getUser(id), list, late: overdueCount(list) }
    })
    .sort((a, b) => b.late - a.late || b.list.length - a.list.length)
  const ownLate = byDue(open.filter((t) => isOverdue(t) && !waiting.includes(t)))
  const goals = units.flatMap((u) => u.members.flatMap((m) => goalsFor(m.id, currentUser))).filter((g) => g.mgmtStatus === 'active').map((g) => goalSummary(g, currentUser))
  const stuck = goals.filter((g) => g.blocker || g.current?.status === 'paused')

  const families = units
    .map((unit) => {
      const list = open.filter((t) => t.unitId === unit.id)
      const { planned, past } = splitVisits(visits.filter((v) => v.unitId === unit.id))
      return {
        unit,
        open: list.length,
        late: overdueCount(list),
        waiting: list.filter((t) => waiting.includes(t)).length,
        blockers: stuck.filter((g) => g.goal.portalUnitId === unit.id).length,
        last: past.find(isHeld),
        next: planned[0],
      }
    })
    .sort((a, b) => b.late + b.blockers - (a.late + a.blockers) || b.waiting - a.waiting)

  const top = [...parties].sort((a, b) => b.list.length - a.list.length)[0]
  const workload = [...new Set(open.map((t) => t.waitingOnIds[0] ?? t.ownerId))]
    .map((id) => ({ id, count: open.filter((t) => (t.waitingOnIds[0] ?? t.ownerId) === id).length }))
    .sort((a, b) => b.count - a.count)
  const quiet = [...open].sort((a, b) => timeOf(a.updatedAt) - timeOf(b.updatedAt)).slice(0, 3)
  const gaps = [...families].sort((a, b) => (a.last?.date ?? '').localeCompare(b.last?.date ?? ''))

  return (
    <div className="page-stack">
      <div>
        <PageHeader
          title="מעקב"
          lede={
            top
              ? `${countHe(waiting.length, 'משימה אחת ממתינה', 'משימות ממתינות')} לגורמים חיצוניים, ${top.list.length} מהן אצל ${top.user?.org ?? top.user?.name}. ${overdueCount(open)} באיחור בסך הכול.`
              : 'אין כרגע משימות שממתינות לגורמים אחרים.'
          }
        />
        <div className="mt-3">
          <Tabs label="תצוגות מעקב" value={tab} onChange={setTab} tabs={[{ id: 'watch', label: 'תמונת מצב רוחבית' }, { id: 'proposals', label: 'הצעות לבדיקה' }]} />
        </div>
      </div>

      {tab === 'watch' && (
        <>
          <Section title="השוואה בין המשפחות">
            <div className="hidden grid-cols-[1.4fr_repeat(4,1fr)_1.2fr_1.2fr] gap-3 bg-cloud px-5 py-2 text-[12px] font-semibold text-slate-gray md:grid">
              <span>משפחה</span><span>פתוחות</span><span>באיחור</span><span>ממתינות לגורם</span><span>חסמי שיקום</span><span>ביקור אחרון</span><span>ביקור הבא</span>
            </div>
            {families.map((f) => (
              <Link key={f.unit.id} to={`/units/${f.unit.id}`} className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 md:grid md:gap-3 text-[14px] hover:bg-soft-cyan md:grid-cols-[1.4fr_repeat(4,1fr)_1.2fr_1.2fr] md:items-center md:px-5">
                <span className="w-full font-semibold text-signal-blue">משפחת {f.unit.familyName}</span>
                {(
                  [
                    ['פתוחות', f.open, false],
                    ['באיחור', f.late, true],
                    ['ממתינות לגורם', f.waiting, false],
                    ['חסמי שיקום', f.blockers, true],
                    ['ביקור אחרון', f.last ? dayLabel(f.last.date) : 'אין', false],
                    ['ביקור הבא', f.next ? dayLabel(f.next.date) : 'לא נקבע', false],
                  ] as const
                ).map(([label, value, alert]) => (
                  <span key={label} className={cn('flex gap-1.5 md:block', value === 0 && 'hidden')}>
                    <span className="text-[13px] text-slate-gray md:hidden">{label}:</span>
                    <span className={alert && Number(value) > 0 ? 'font-bold text-danger' : value === 0 ? 'text-slate-gray' : ''}>{value}</span>
                  </span>
                ))}
              </Link>
            ))}
          </Section>

          <Columns
            main={
              <>
                {parties.length === 0 && <Section title="המתנה לגורמים"><Empty>אין המתנות פתוחות</Empty></Section>}
                {parties.map((party) => (
                  <Section
                    key={party.id}
                    title={party.user?.org && party.user.role === 'molecule' ? party.user.org : (party.user?.name ?? '')}
                    count={party.list.length}
                    hint={`${party.user?.name}${party.late ? ` · ${party.late} באיחור` : ''}`}
                    action={<MoreLink to={`/tasks?view=active&waiting=${party.id}`}>לרשימה</MoreLink>}
                  >
                    {party.list.map((task) => (
                      <WorkRow key={task.id} task={task} hideHolder message={latestMessage(messages, task.id)} href={`/tasks/${task.id}#task-reply`} action="פנייה" />
                    ))}
                  </Section>
                ))}
                {ownLate.length > 0 && (
                  <Section title="באיחור אצל צוות המת״מים" count={ownLate.length}>
                    {ownLate.map((task) => <WorkRow key={task.id} task={task} />)}
                  </Section>
                )}
              </>
            }
            side={
              <Section title="חסמים בשיקום" count={stuck.length} hint="חסמים שתועדו בשלב פעיל">
                {stuck.length === 0 ? <Empty>לא תועדו חסמים בשלבים פעילים</Empty> : stuck.map((g) => <GoalRow key={g.goal.id} summary={g} showPerson />)}
              </Section>
            }
          />
        </>
      )}

      {tab === 'proposals' && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Proposal title="מעקב התחייבויות של משרדים" note="רישום של מה שהמשרד התחייב לבצע ועד מתי. דוגמאות להמחשה.">
            <ul className="space-y-2">
              {parties.slice(0, 2).map((party, i) => (
                <li key={party.id} className="rounded-lg bg-paper p-3 text-[14px]">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{party.user?.org}</span>
                    <Badge tone={i === 0 ? 'danger' : 'success'}>{i === 0 ? 'המועד שהובטח עבר' : 'בזמן'}</Badge>
                  </div>
                  <p className="mt-1">{i === 0 ? 'מסירת תשובה בכתב' : 'השלמת בדיקת המסמכים'} · {subjectLabel(party.list[0].unitId, party.list[0].memberId)}</p>
                  <p className="text-[13px] text-slate-gray">התחייבות של {party.user?.name}</p>
                  <div className="mt-2"><ProposalAction>שליחת תזכורת</ProposalAction></div>
                </li>
              ))}
            </ul>
          </Proposal>
          <Proposal title="פערים ברצף הטיפול" note="התראה כשמשפחה לא נפגשה עם הצוות זמן רב. סף להמחשה: 14 ימים.">
            <ul className="space-y-2">
              {gaps.map((f) => {
                const days = f.last ? -daysFromToday(f.last.date) : null
                return (
                  <li key={f.unit.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-[14px]">
                    <span className="font-semibold">משפחת {f.unit.familyName}</span>
                    <span className={days === null || days >= 14 ? 'font-semibold text-danger' : 'text-slate-gray'}>
                      {days === null ? 'אין ביקור מתועד' : days === 0 ? 'ביקור היום' : `${daysHe(days)} מאז הביקור האחרון`}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Proposal>
          <Proposal title="משימות ללא עדכון" note="זיהוי משימות שנעצרו. סף להמחשה: 7 ימים.">
            <ul className="space-y-2">
              {quiet.map((task) => {
                const days = idleDays(task.updatedAt)
                return (
                  <li key={task.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-[14px]">
                    <span className="font-semibold">{task.title}</span>
                    <span className={days >= 7 ? 'font-semibold text-danger' : 'text-slate-gray'}>{days === 0 ? 'עודכנה היום' : `${daysHe(days)} ללא עדכון`}</span>
                  </li>
                )
              })}
            </ul>
          </Proposal>
          <Proposal title="עומס לפי גורם מטפל" note={`מספר המשימות שנמצאות כרגע אצל כל גורם, נכון ל־${formatDateHe(todayIso())}.`}>
            <ul className="space-y-3">
              {workload.map((w) => (
                <li key={w.id} className="text-[14px]">
                  <div className="flex justify-between"><span>{getUser(w.id)?.name}</span><span className="font-semibold">{w.count}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-paper"><div className="h-2 rounded-full bg-ink-navy" style={{ width: `${(w.count / workload[0].count) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </Proposal>
        </div>
      )}
    </div>
  )
}
