import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Empty, PageHeader, Section, VisitRow, Pending } from '@/components/work/WorkUi'
import { canRecordVisit, visibleUnits } from '@/lib/access'
import { splitVisits, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'

export function CaseloadVisits() {
  const { currentUser } = useApp()
  const [unitId, setUnitId] = useState('all')
  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const { visits, ready, error } = useVisits(units.map((u) => u.id), currentUser.id)
  const { planned, past } = splitVisits(visits.filter((v) => unitId === 'all' || v.unitId === unitId))

  return (
    <div className="page-stack">
      <PageHeader
        title="ביקורים"
        lede="ביקורים ומפגשים עם המשפחות בשיוך שלך"
        actions={
          <>
            <select className="h-10 rounded-[10px] border border-hairline bg-paper px-2 text-[14px]" value={unitId} onChange={(e) => setUnitId(e.target.value)} aria-label="סינון לפי משפחה">
              <option value="all">כל המשפחות</option>
              {units.map((u) => <option key={u.id} value={u.id}>משפחת {u.familyName}</option>)}
            </select>
            {canRecordVisit(currentUser) && (
              <Button asChild><Link to={unitId === 'all' ? '/visits/new' : `/visits/new?unitId=${unitId}`}>תיעוד ביקור</Link></Button>
            )}
          </>
        }
      />
      {currentUser.role === 'molecule' && <Pending>היקף המידע לנציג: כל הביקורים של המשפחות המשויכות.</Pending>}
      {error && <p className="text-danger" role="alert">{error}</p>}
      {!ready && <p className="text-slate-gray">טוען ביקורים…</p>}
      {ready && !error && (
        <>
          <Section title="מתוכננים" count={planned.length}>
            {planned.length === 0 ? <Empty>אין ביקורים מתוכננים</Empty> : planned.map((v) => <VisitRow key={v.id} visit={v} />)}
          </Section>
          <Section title="התקיימו" count={past.length}>
            {past.length === 0 ? <Empty>אין ביקורים מתועדים</Empty> : past.map((v) => <VisitRow key={v.id} visit={v} />)}
          </Section>
        </>
      )}
    </div>
  )
}
