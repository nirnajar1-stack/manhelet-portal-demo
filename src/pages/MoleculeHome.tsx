import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Input } from '@/components/ui/input'
import { Columns, Empty, MoreLink, PageHeader, Section, WorkRow } from '@/components/work/WorkUi'
import { getMember, getUnit, getUser } from '@/data/mock'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { groupGovHome } from '@/lib/home-queues'
import { compareTasks, isTerminalTask, taskMatchesQuery } from '@/lib/task-queue'
import { formatRelativeHe } from '@/lib/utils'
import { countHe, latestMessage, overdueCount, timeOf, useTaskMessages } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { Task } from '@/types'

const byDue = (tasks: Task[]) => [...tasks].sort((a, b) => compareTasks(a, b, 'due', 'asc'))

export function MoleculeHome() {
  const { currentUser, tasks, refreshTasks } = useApp()
  const [query, setQuery] = useState('')
  const [unitId, setUnitId] = useState('all')

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const myTasks = useMemo(() => visibleTasks(currentUser, tasks), [tasks, currentUser])
  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const messages = useTaskMessages(myTasks, currentUser.id)

  if (currentUser.role === 'family') return <Navigate to="/families" replace />
  if (currentUser.role !== 'molecule') return <Navigate to="/" replace />

  const filtered = myTasks.filter(
    (task) =>
      (unitId === 'all' || task.unitId === unitId) &&
      taskMatchesQuery(task, query, {
        unit: getUnit(task.unitId)?.familyName,
        member: getMember(task.unitId, task.memberId)?.name,
      }),
  )
  const filtering = unitId !== 'all' || query.trim() !== ''
  const groups = groupGovHome(filtered, currentUser.id)
  const answered = (task: Task) => latestMessage(messages, task.id)?.authorId === currentUser.id
  const toAnswer = byDue(groups.waitingOnMe.filter((t) => !answered(t)))
  const replied = byDue(groups.waitingOnMe.filter(answered))
  const others = byDue([...groups.waitingOnOthers, ...groups.involved])
  const late = overdueCount(toAnswer)
  const done = filtered.filter(isTerminalTask).sort((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt)).slice(0, 3)

  return (
    <div className="page-stack">
      <PageHeader
        title="היום"
        lede={
          <>
            {currentUser.org} · {countHe(toAnswer.length, 'משימה אחת ממתינה', 'משימות ממתינות')} למענה שלך
            {late > 0 && <span className="whitespace-nowrap font-semibold text-danger"> · {late} באיחור</span>}
          </>
        }
        actions={
          <>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש במשימות" aria-label="חיפוש במשימות" className="min-w-0 flex-1 bg-paper sm:w-48" />
            <select className="h-10 rounded-[10px] border border-hairline bg-paper px-2 text-[14px]" value={unitId} onChange={(e) => setUnitId(e.target.value)} aria-label="סינון לפי משפחה">
              <option value="all">כל המשפחות</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>משפחת {unit.familyName}</option>
              ))}
            </select>
          </>
        }
      />
      {filtering && (
        <button type="button" className="self-start text-[13px] font-semibold text-signal-blue hover:underline" onClick={() => { setQuery(''); setUnitId('all') }}>
          ניקוי הסינון
        </button>
      )}

      <Columns
        main={
          <>
            <Section title="ממתינות למענה שלי" count={toAnswer.length} hint="לפי סדר תאריכי היעד">
              {toAnswer.length === 0 ? (
                <Empty>{filtering ? 'אין משימות שתואמות לסינון' : 'השבת על כל המשימות שהופנו אליך'}</Empty>
              ) : (
                toAnswer.map((task) => {
                  const last = latestMessage(messages, task.id)
                  const asker = getUser(last?.authorId ?? task.ownerId)?.name
                  return (
                    <WorkRow
                      key={task.id}
                      task={task}
                      hideHolder
                      href={`/tasks/${task.id}#task-reply`}
                      action="מענה"
                      detail={
                        <>
                          <p>{task.description}</p>
                          <p className="mt-1 text-[13px] text-slate-gray">
                            {last ? (
                              <>
                                <span className="font-medium text-ink-navy">{asker}:</span> {last.body} · {formatRelativeHe(last.createdAt)}
                              </>
                            ) : (
                              `נשלחה על ידי ${asker}`
                            )}
                          </p>
                        </>
                      }
                    />
                  )
                })
              )}
            </Section>

            <Section title="השבתי, והמשימה עדיין פתוחה" count={replied.length} hint="התגובה שלך היא האחרונה בשיחה. המת״ם מחליט על המשך הטיפול ועל סגירה." pending="כל תגובה מעבירה לכאן את המשימה, בלי הבחנה בין עדכון, מענה מקצועי וסיום חלק.">
              {replied.length === 0 ? (
                <Empty>כאן יופיעו משימות שהשבת עליהן</Empty>
              ) : (
                replied.map((task) => <WorkRow key={task.id} task={task} hideHolder message={latestMessage(messages, task.id)} action="הוספת עדכון" />)
              )}
            </Section>

            <Section title="משימות נוספות בהשתתפותי" count={others.length} hint="הטיפול כרגע אצל גורם אחר">
              {others.length === 0 ? (
                <Empty>אין משימות נוספות</Empty>
              ) : (
                others.map((task) => <WorkRow key={task.id} task={task} message={latestMessage(messages, task.id)} />)
              )}
            </Section>
          </>
        }
        side={
          <>
            <Section title="משפחות בשיוך שלי" pending="שיוך נציג למשפחות וגישה לתיק">
              {units.map((unit) => {
                const pending = groupGovHome(myTasks.filter((t) => t.unitId === unit.id), currentUser.id).waitingOnMe.filter((t) => !answered(t)).length
                return (
                  <Link key={unit.id} to={`/units/${unit.id}`} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-soft-cyan sm:px-5">
                    <span>
                      <span className="block text-[14px] font-semibold">משפחת {unit.familyName}</span>
                      <span className="text-[12px] text-slate-gray">מת״ם: {getUser(unit.matamId)?.name}</span>
                    </span>
                    {pending > 0 && <span className="text-[12px] font-semibold text-ink-navy">{pending} למענה</span>}
                  </Link>
                )
              })}
            </Section>
            <Section title="הושלמו לאחרונה" action={<MoreLink to="/tasks?view=done">הכול</MoreLink>}>
              {done.length === 0 ? <Empty>אין משימות שהושלמו</Empty> : done.map((task) => <WorkRow key={task.id} task={task} />)}
            </Section>
          </>
        }
      />
    </div>
  )
}
