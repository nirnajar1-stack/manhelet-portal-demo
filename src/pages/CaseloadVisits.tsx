import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchUnitExtras } from '@/api/stubs'
import { Panel } from '@/components/ui/card'
import { getMember } from '@/data/mock'
import { canRecordVisit, visibleUnits } from '@/lib/access'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Visit } from '@/types'

type Row = Visit & { familyName: string; personName: string }

export function CaseloadVisits() {
  const { currentUser } = useApp()
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const units = useMemo(() => visibleUnits(currentUser), [currentUser])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const batches = await Promise.all(
          units.map(async (unit) => {
            const extras = await fetchUnitExtras(unit.id, currentUser.id)
            return extras.visits.map((visit) => ({
              ...visit,
              familyName: unit.familyName,
              personName: getMember(unit.id, visit.memberId)?.name ?? 'לא שויך אדם',
            }))
          }),
        )
        if (cancelled) return
        setRows(batches.flat().sort((a, b) => b.date.localeCompare(a.date)))
        setError(null)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'טעינת הביקורים נכשלה')
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentUser.id, units])

  return (
    <div className="page-stack">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">ביקורים</h1>
          <p className="page-lede">אדם, יחידה, מועד, והאם הביקור שייך לשיקום.</p>
        </div>
        {canRecordVisit(currentUser) && (
          <Link
            to="/units?intent=visit"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink-navy px-4 text-[14px] font-semibold text-paper"
          >
            תיעוד ביקור
          </Link>
        )}
      </div>
      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
      {!ready && <p className="text-slate-gray">טוען ביקורים…</p>}
      {ready && !error && rows.length === 0 && (
        <Panel>
          <p className="text-[14px] text-slate-gray">אין ביקורים בהיקף שלך.</p>
        </Panel>
      )}
      {rows.length > 0 && (
        <Panel className="!p-0 overflow-hidden">
          <div className="hidden border-b border-hairline px-5 py-2 text-[12px] font-semibold text-slate-gray sm:grid sm:grid-cols-[1.2fr_1fr_7rem_6rem_5rem]">
            <span>אדם</span>
            <span>יחידה</span>
            <span>מועד</span>
            <span>שיקום</span>
            <span>פתיחה</span>
          </div>
          <ul className="divide-y divide-hairline">
            {rows.map((visit) => (
              <li key={visit.id}>
                <Link
                  to={`/units/${visit.unitId}/visits/${visit.id}`}
                  className="grid gap-1 px-4 py-3 hover:bg-soft-cyan sm:grid-cols-[1.2fr_1fr_7rem_6rem_5rem] sm:items-center sm:px-5"
                >
                  <span className="text-[14px] font-semibold text-ink-navy">{visit.personName}</span>
                  <span className="text-[13px] text-slate-gray">משפחת {visit.familyName}</span>
                  <span className="text-[13px] text-slate-gray">{formatDateHe(visit.date)}</span>
                  <span className="text-[13px] text-slate-gray">
                    {visit.activityAffiliation === 'rehab' ? 'שיקום' : 'שגרה'}
                  </span>
                  <span className="text-[13px] font-semibold text-signal-blue">פתח ביקור</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-[13px] text-slate-gray">
        עריכת ביקור, ביטול, וסוגי מפגש נוספים ממתינים להכרעה 17.
      </p>
    </div>
  )
}
