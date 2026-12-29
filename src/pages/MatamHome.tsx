import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, ClipboardPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ActivityFeed, Columns, Empty, MoreLink, PageHeader, Section, VisitRow, WorkRow, Pending } from '@/components/work/WorkUi'
import { matamCaseloadTasks, visibleUnits } from '@/lib/access'
import { groupMatamHome } from '@/lib/home-queues'
import { isTerminalTask, needsTreatment, todayIso } from '@/lib/task-queue'
import { buildActivity, byUrgency, countHe, daysFromToday, latestMessage, overdueCount, splitVisits, useTaskMessages, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'

export function MatamHome() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const myTasks = useMemo(() => matamCaseloadTasks(currentUser, tasks), [tasks, currentUser])
  const messages = useTaskMessages(myTasks, currentUser.id)
  const { visits } = useVisits(units.map((u) => u.id), currentUser.id)

  const groups = groupMatamHome(myTasks, currentUser.id, seen)
  const replies = byUrgency(groups.replies)
  const treatment = byUrgency(groups.treatment)
  const waiting = byUrgency(groups.waiting)
  const open = myTasks.filter((t) => !isTerminalTask(t))
  const rest = open.length - replies.length - treatment.length - waiting.length
  const late = overdueCount(open)
  const attention = open.filter((t) => needsTreatment(t, { seenReplyIds: seen })).length
  const waitingWithReply = replies.filter((t) => t.waitingOnIds.length > 0 && !t.waitingOnIds.includes(currentUser.id)).length
  const { planned } = splitVisits(visits)
  const doneToday = buildActivity({
    tasks: myTasks,
    messages,
    visits,
    showPerson: true,
  }).filter((item) => {
    if (daysFromToday(todayIso(new Date(item.at))) !== 0) return false
    return item.kind === 'visit' || messages.some((m) => m.id === item.id && m.authorId === currentUser.id)
  })
  const today = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${todayIso()}T12:00:00`))

  return (
    <div className="page-stack min-w-0">
      <PageHeader
        title="היום"
        lede={
          <>
            {today} · {countHe(attention, 'משימה אחת דורשת', 'משימות דורשות')} התייחסות
            {late > 0 && <span className="whitespace-nowrap font-semibold text-danger"> · {late} באיחור</span>}
          </>
        }
        actions={
          <>
            <Button asChild>
              <Link to="/tasks/new">
                <ClipboardPlus className="h-4 w-4" aria-hidden />
                משימה חדשה
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/visits/new">
                <CalendarPlus className="h-4 w-4" aria-hidden />
                תיעוד ביקור
              </Link>
            </Button>
          </>
        }
      />
      <Pending>תאריך יעד שעבר מוצג כאיחור, והמשימות מחולקות לפי השדה «ממתין ל». משמעות שני השדות טרם נקבעה.</Pending>

      <Columns
        main={
          <>
            <Section title="תגובות חדשות" count={replies.length} hint="גורמים אחרים עדכנו במשימות שלך">
              {replies.length === 0 ? (
                <Empty>קראת את כל התגובות</Empty>
              ) : (
                replies.map((task) => (
                  <WorkRow key={task.id} task={{ ...task, hasNewReply: false }} message={latestMessage(messages, task.id)} action="קריאה ומענה" />
                ))
              )}
            </Section>
            <Section
              title="לטיפול שלי"
              count={treatment.length}
              hint="משימות דחופות, באיחור או שסומנו לטיפול"
              action={<MoreLink to="/tasks?view=active">כל המשימות</MoreLink>}
            >
              {treatment.length === 0 ? (
                <Empty>אין כרגע משימה שדורשת טיפול מיידי</Empty>
              ) : (
                treatment.map((task) => (
                  <WorkRow key={task.id} task={{ ...task, hasNewReply: false }} message={latestMessage(messages, task.id)} detail={latestMessage(messages, task.id) ? undefined : task.description} action="פתיחה" />
                ))
              )}
              {rest > 0 && (
                <Link to="/tasks?view=open" className="block px-4 py-3 text-[13px] font-semibold text-signal-blue hover:bg-soft-cyan sm:px-5">
                  {rest === 1 ? 'עוד משימה פתוחה אחת ללא דחיפות מיוחדת' : `עוד ${rest} משימות פתוחות ללא דחיפות מיוחדת`}
                </Link>
              )}
            </Section>
            {doneToday.length > 0 && (
              <Section title="מה עדכנתי היום" count={doneToday.length}>
                <ActivityFeed items={doneToday} limit={4} />
              </Section>
            )}
          </>
        }
        side={
          <>
            <Section title="ממתינות לגורם אחר" count={waiting.length} hint={waitingWithReply ? `ועוד ${waitingWithReply} ב«תגובות חדשות»` : undefined} action={<MoreLink to="/follow-up">למעקב</MoreLink>}>
              {waiting.length === 0 ? (
                <Empty>אין משימות שממתינות לגורם אחר</Empty>
              ) : (
                waiting.map((task) => <WorkRow key={task.id} task={task} />)
              )}
            </Section>
            <Section title="ביקורים קרובים" action={<MoreLink to="/visits">כל הביקורים</MoreLink>}>
              {planned.length === 0 ? <Empty>אין ביקורים מתוכננים</Empty> : planned.slice(0, 3).map((v) => <VisitRow key={v.id} visit={v} />)}
            </Section>
            <Section title="המשפחות שלי">
              {units.map((unit) => {
                const unitOpen = open.filter((t) => t.unitId === unit.id)
                const unitLate = overdueCount(unitOpen)
                return (
                  <div key={unit.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={`/units/${unit.id}`} className="text-[14px] font-semibold hover:underline">
                        משפחת {unit.familyName}
                      </Link>
                      <span className="text-[12px] text-slate-gray">
                        {unitLate > 0 && <span className="whitespace-nowrap font-semibold text-danger">{unitLate} באיחור · </span>}
                        {unitOpen.length} פתוחות
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4">
                      {unit.members.map((member) => (
                        <Link key={member.id} to={`/units/${unit.id}/people/${member.id}`} className="py-1 text-[13px] text-signal-blue hover:underline">
                          {member.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )
              })}
            </Section>
          </>
        }
      />
    </div>
  )
}
