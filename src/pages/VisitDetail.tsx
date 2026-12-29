import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Panel } from '@/components/ui/card'
import { fetchUnitExtras } from '@/api/stubs'
import { getUnit } from '@/data/mock'
import { canViewUnit } from '@/lib/access'
import { getGoal, getStage } from '@/lib/rehab-workflow/store'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Visit } from '@/types'

export function VisitDetail() {
  const { unitId, visitId } = useParams()
  const { currentUser } = useApp()
  const unit = unitId ? getUnit(unitId) : undefined
  const allowed = Boolean(unitId && canViewUnit(currentUser, unitId))
  const [visit, setVisit] = useState<Visit | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!unitId || !allowed) {
      setReady(true)
      return
    }
    void fetchUnitExtras(unitId, currentUser.id)
      .then((extras) => {
        setVisit(extras.visits.find((item) => item.id === visitId) ?? null)
        setError(null)
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setReady(true))
  }, [unitId, visitId, allowed, currentUser.id])

  if (!unit) return <p className="text-slate-gray">יחידה לא נמצאה</p>
  if (!allowed) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">אין הרשאה לצפות בביקור זה.</p>
        <Link to="/units" className="mt-3 inline-flex text-signal-blue hover:underline">
          חזרה ליחידות
        </Link>
      </Panel>
    )
  }
  if (!ready) return <p className="text-slate-gray">טוען ביקור…</p>
  if (error) {
    return (
      <p className="text-danger" role="alert">
        {error}
      </p>
    )
  }
  if (!visit) return <p className="text-slate-gray">הביקור לא נמצא בתיק.</p>

  const member = unit.members.find((item) => item.id === visit.memberId)
  const participants = (visit.participantMemberIds ?? [])
    .map((id) => unit.members.find((item) => item.id === id))
    .filter(Boolean)
  const stage = visit.rehabPrimaryStageId ? getStage(visit.rehabPrimaryStageId) : undefined
  const goal = stage ? getGoal(stage.personalGoalId) : undefined

  return (
    <div className="page-stack">
      <div className="text-[12px] text-slate-gray">
        <Link to={`/units/${unit.id}?tab=visits`} className="hover:text-ink-navy">
          ביקורי משפחת {unit.familyName}
        </Link>
      </div>
      <h1 className="page-title">פרטי ביקור</h1>
      <Panel>
        <dl className="grid gap-3 text-[14px] sm:grid-cols-2">
          <div>
            <dt className="text-[12px] text-mist-gray">מועד</dt>
            <dd>{formatDateHe(visit.date)}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">סוג</dt>
            <dd>{visit.visitTypeHe ?? 'לא צוין'}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">שעה</dt>
            <dd>{visit.timeHe ?? 'לא צוינה'}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">אופן קיום</dt>
            <dd>{visit.modeHe ?? 'לא צוין'}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">שיוך</dt>
            <dd>{visit.activityAffiliation === 'rehab' ? 'פעילות שיקומית' : 'פעילות שוטפת'}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">סטטוס</dt>
            <dd>{visit.status === 'completed' ? 'התקיים' : visit.status ?? 'לא צוין'}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">מבצע</dt>
            <dd>{visit.visitedBy}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-mist-gray">אדם ראשי</dt>
            <dd>
              {member ? (
                <Link
                  className="font-semibold text-signal-blue hover:underline"
                  to={`/units/${unit.id}/people/${member.id}`}
                >
                  {member.name}
                </Link>
              ) : (
                'לא שויך'
              )}
            </dd>
          </div>
        </dl>
        <h2 className="mt-4 text-[15px] font-semibold">משתתפים</h2>
        {participants.length === 0 ? (
          <p className="mt-1 text-[13px] text-slate-gray">לא נרשמו משתתפים נוספים</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {participants.map((person) => (
              <li key={person!.id}>
                <Link
                  className="text-signal-blue hover:underline"
                  to={`/units/${unit.id}/people/${person!.id}`}
                >
                  {person!.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <h2 className="mt-4 text-[15px] font-semibold">סיכום ותיעוד</h2>
        <p className="mt-1 text-[14px] leading-relaxed">{visit.summary}</p>
        <h2 className="mt-4 text-[15px] font-semibold">פעולות המשך</h2>
        <p className="mt-1 text-[14px] leading-relaxed">
          {visit.followUpHe ?? 'לא נרשמו פעולות המשך'}
        </p>
        {goal && stage && (
          <Link
            className="mt-3 inline-flex text-[14px] font-semibold text-signal-blue hover:underline"
            to={`/rehab/goals/${goal.id}?stage=${stage.id}`}
          >
            {goal.nameHe} › {stage.nameHe}
          </Link>
        )}
        <p className="mt-4 text-[13px] text-slate-gray">
          עריכה וביטול ביקור ממתינים להכרעה 17. המבנה המוצע מוצג כאן כהמחשה בלבד.
        </p>
        <div className="mt-3 rounded-lg border border-dashed border-hairline p-3">
          <p className="text-[12px] font-semibold text-warning-text">הצעה, טרם אושר</p>
          <p className="mt-1 text-[13px] text-slate-gray">
            עריכת סיכום וביטול ביקור יופיעו כאן רק אחרי הכרעה 17.
          </p>
        </div>
      </Panel>
    </div>
  )
}
