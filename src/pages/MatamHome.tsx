import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClipboardPlus } from 'lucide-react'
import { fetchUnitExtras } from '@/api/stubs'
import { DecisionRow } from '@/components/tasks/DecisionRow'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { getMember } from '@/data/mock'
import { matamCaseloadTasks, visibleUnits } from '@/lib/access'
import {
  isOpenWork,
  isTerminalTask,
  needsTreatment,
  showsNewReply,
} from '@/lib/task-queue'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Visit } from '@/types'

export function MatamHome() {
  const { currentUser, tasks, refreshTasks, seenReplyIds } = useApp()
  const seen = useMemo(() => new Set(seenReplyIds), [seenReplyIds])
  const navigate = useNavigate()
  const [visits, setVisits] = useState<(Visit & { familyName: string })[]>([])

  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])

  const units = useMemo(() => visibleUnits(currentUser), [currentUser])

  useEffect(() => {
    let cancelled = false
    void Promise.all(
      units.map(async (unit) => {
        const extras = await fetchUnitExtras(unit.id, currentUser.id)
        return extras.visits.map((visit) => ({ ...visit, familyName: unit.familyName }))
      }),
    ).then((batches) => {
      if (!cancelled) setVisits(batches.flat())
    })
    return () => {
      cancelled = true
    }
  }, [currentUser.id, units])

  const myTasks = useMemo(
    () => matamCaseloadTasks(currentUser, tasks),
    [tasks, currentUser],
  )

  const replyTasks = myTasks.filter((task) => showsNewReply(task, seen))
  const treatmentTasks = myTasks.filter(
    (task) => needsTreatment(task, { seenReplyIds: seen }) && !showsNewReply(task, seen),
  )
  const waitingTasks = myTasks.filter(
    (task) =>
      !isTerminalTask(task) &&
      task.waitingOnIds.length > 0 &&
      !task.waitingOnIds.includes(currentUser.id) &&
      !replyTasks.some((item) => item.id === task.id) &&
      !treatmentTasks.some((item) => item.id === task.id),
  )
  const replies = replyTasks.slice(0, 5)
  const treatment = treatmentTasks.slice(0, 5)
  const waiting = waitingTasks.slice(0, 5)
  const upcoming = visits
    .filter((visit) => visit.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4)

  return (
    <div className="page-stack min-w-0">
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="page-title">היום</h1>
          <p className="page-lede">
            {replyTasks.length} מענים חדשים · {treatmentTasks.length} לטיפול · {waitingTasks.length} ממתינות לגורם אחר
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="min-h-11" onClick={() => navigate('/tasks/new')}>
            <ClipboardPlus className="h-4 w-4" />
            פתיחת משימה חדשה
          </Button>
          <Button size="sm" variant="outline" className="min-h-11" onClick={() => navigate('/visits/new')}>
            תיעוד ביקור
          </Button>
        </div>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-3">
          <h2 className="text-[17px] font-semibold">מענה חדש</h2>
        </div>
        {replies.length === 0 ? (
          <p className="px-4 py-6 text-[14px] text-slate-gray">אין תגובה חדשה שממתינה לך</p>
        ) : (
          replies.map((task) => (
            <DecisionRow
              key={task.id}
              task={task}
              userId={currentUser.id}
              seenReplyIds={seen}
              actionLabel="פתח את המענה"
            />
          ))
        )}
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <h2 className="text-[17px] font-semibold">משימות הדורשות טיפול</h2>
          <Link to="/tasks" className="text-[13px] font-semibold text-signal-blue hover:underline">
            מרכז המשימות
          </Link>
        </div>
        {treatment.length === 0 ? (
          <p className="px-4 py-6 text-[14px] text-slate-gray">אין משימה שדורשת טיפול כרגע</p>
        ) : (
          treatment.map((task) => (
            <DecisionRow
              key={task.id}
              task={task}
              userId={currentUser.id}
              seenReplyIds={seen}
              actionLabel="פתח לטיפול"
            />
          ))
        )}
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-hairline px-4 py-3">
          <h2 className="text-[17px] font-semibold">ממתינות לגורם אחר</h2>
        </div>
        {waiting.length === 0 ? (
          <p className="px-4 py-6 text-[14px] text-slate-gray">אין משימה שממתינה לגורם אחר</p>
        ) : (
          waiting.map((task) => (
            <DecisionRow
              key={task.id}
              task={task}
              userId={currentUser.id}
              seenReplyIds={seen}
              actionLabel="פתח מעקב"
            />
          ))
        )}
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <h2 className="text-[17px] font-semibold">ביקורים קרובים</h2>
          <Link to="/visits" className="text-[13px] font-semibold text-signal-blue hover:underline">
            כל הביקורים
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="px-4 py-6 text-[14px] text-slate-gray">אין ביקור מתוכנן בנתוני הדמו</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {upcoming.map((visit) => {
              const member = getMember(visit.unitId, visit.memberId)
              return (
                <li key={visit.id}>
                  <Link
                    to={`/units/${visit.unitId}/visits/${visit.id}`}
                    className="block px-4 py-3 hover:bg-soft-cyan"
                  >
                    <div className="font-semibold text-signal-blue">
                      {formatDateHe(visit.date)}
                      {visit.timeHe ? ` · ${visit.timeHe}` : ''} · משפחת {visit.familyName}
                    </div>
                    <p className="text-[13px] text-slate-gray">
                      {member?.name ?? 'ללא אדם ראשי'} · {visit.summary}
                    </p>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-3 text-[16px] font-semibold">מעבר ישיר</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {units.slice(0, 6).map((unit) => (
            <li key={unit.id} className="rounded-lg border border-hairline px-3 py-2">
              <Link to={`/units/${unit.id}`} className="font-semibold text-signal-blue hover:underline">
                משפחת {unit.familyName}
              </Link>
              <div className="mt-1 flex flex-wrap gap-2">
                {unit.members.map((member) => (
                  <Link
                    key={member.id}
                    to={`/units/${unit.id}/people/${member.id}`}
                    className="text-[12px] text-slate-gray hover:underline"
                  >
                    {member.name}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-slate-gray">
          {myTasks.filter(isOpenWork).length} משימות פתוחות בהיקף שלך. המעקב הרוחבי נמצא במסך המעקב.
        </p>
        <Link to="/follow-up" className="mt-1 inline-flex text-[13px] font-semibold text-signal-blue hover:underline">
          פתיחת מרכז המעקב
        </Link>
      </Panel>
    </div>
  )
}
