import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchUnitExtras } from '@/api/stubs'
import { Panel } from '@/components/ui/card'
import { canRecordVisit, visibleUnits } from '@/lib/access'
import { formatDateHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { Visit } from '@/types'

type Row = Visit & { familyName: string }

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
          <p className="page-lede">ביקורים שכבר תועדו ביחידות שבהיקף שלך.</p>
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
          <ul className="divide-y divide-hairline">
            {rows.map((visit) => (
              <li key={visit.id}>
                <Link
                  to={`/units/${visit.unitId}/visits/${visit.id}`}
                  className="block px-4 py-3 hover:bg-soft-cyan sm:px-5"
                >
                  <div className="text-[14px] font-semibold text-signal-blue">
                    {visit.summary}
                  </div>
                  <div className="mt-1 text-[12px] text-slate-gray">
                    משפחת {visit.familyName} · {formatDateHe(visit.date)} · {visit.visitedBy}
                    {visit.visitTypeHe ? ` · ${visit.visitTypeHe}` : ''}
                  </div>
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
