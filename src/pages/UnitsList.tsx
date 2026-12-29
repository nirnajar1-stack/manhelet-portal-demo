import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Panel } from '@/components/ui/card'
import { PageHeader, Pending } from '@/components/work/WorkUi'
import { getUser } from '@/data/mock'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { isTerminalTask, isWaitingOnUser } from '@/lib/task-queue'
import { formatRelativeHe } from '@/lib/utils'
import { overdueCount, timeOf } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'

export function UnitsList() {
  const { currentUser, tasks } = useApp()
  const [params] = useSearchParams()
  const intent = params.get('intent')
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('all')
  const [lateOnly, setLateOnly] = useState(false)
  const isGov = currentUser.role === 'molecule'

  const rows = useMemo(
    () =>
      visibleUnits(currentUser)
        .map((unit) => {
          const all = visibleTasks(currentUser, tasks.filter((t) => t.unitId === unit.id))
          const open = all.filter((t) => !isTerminalTask(t))
          const last = all.map((t) => t.updatedAt).sort((a, b) => timeOf(b) - timeOf(a))[0]
          return { unit, open: open.length, late: overdueCount(open), mine: open.filter((t) => isWaitingOnUser(t, currentUser.id)).length, last }
        })
        .sort((a, b) => b.mine - a.mine || b.late - a.late || b.open - a.open),
    [currentUser, tasks],
  )
  const regions = [...new Set(rows.map((r) => r.unit.region))]
  const q = query.trim()
  const filtered = rows.filter(
    ({ unit, late }) =>
      (region === 'all' || unit.region === region) &&
      (!lateOnly || late > 0) &&
      (!q || unit.familyName.includes(q) || unit.region.includes(q) || unit.members.some((m) => m.name.includes(q))),
  )

  return (
    <div className="page-stack">
      <PageHeader
        title={isGov ? 'משפחות' : 'יחידות טיפול'}
        lede={intent === 'visit' ? 'בחירת משפחה לתיעוד ביקור' : intent === 'rehab' ? 'בחירת משפחה לעדכון שיקום' : `${rows.length} משפחות ${isGov ? 'בשיוך שלך' : 'באחריותך'}`}
      />
      {isGov && <Pending>היקף המידע לנציג: שיוך למשפחות וגישה לתיקים שלהן.</Pending>}
      <div className="flex flex-wrap items-center gap-2">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש משפחה או אדם" aria-label="חיפוש משפחה או אדם" className="bg-paper sm:max-w-xs" />
        <select className="h-10 rounded-[10px] border border-hairline bg-paper px-2 text-[14px]" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="אזור">
          <option value="all">כל האזורים</option>
          {regions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <label className="inline-flex min-h-10 items-center gap-2 px-1 text-[14px]">
          <input type="checkbox" checked={lateOnly} onChange={(e) => setLateOnly(e.target.checked)} className="accent-ink-navy" />
          רק עם משימות באיחור
        </label>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <ul className="divide-y divide-hairline">
          {filtered.map(({ unit, open, late, mine, last }) => {
            const href = intent === 'visit' ? `/visits/new?unitId=${unit.id}` : intent === 'rehab' ? `/units/${unit.id}?tab=rehab&action=rehab` : `/units/${unit.id}`
            return (
              <li key={unit.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={href} className="text-[16px] font-semibold hover:underline">משפחת {unit.familyName}</Link>
                    <Badge tone="muted">{unit.region}</Badge>
                    {mine > 0 && <Badge tone="accent">{mine} הופנו אליי</Badge>}
                  </div>
                  <p className="mt-1 max-w-2xl text-[14px] text-slate-gray">{unit.summary}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                    {unit.members.map((m) => (
                      <Link key={m.id} to={`/units/${unit.id}/people/${m.id}`} className="text-signal-blue hover:underline">{m.name}</Link>
                    ))}
                    <span className="text-slate-gray">
                      {isGov ? `מת״ם: ${getUser(unit.matamId)?.name}` : last ? `עדכון אחרון: ${formatRelativeHe(last)}` : ''}
                    </span>
                  </div>
                </div>
                <Link to={`/tasks?view=active&unit=${unit.id}`} className="flex shrink-0 gap-5 rounded-lg px-2 py-1 text-[13px] hover:bg-soft-cyan sm:text-center">
                  <span><span className="text-[18px] font-semibold tabular-nums sm:block">{open}</span> <span className="text-slate-gray">פתוחות</span></span>
                  <span><span className={`text-[18px] font-semibold tabular-nums sm:block ${late ? 'text-danger' : 'text-slate-gray'}`}>{late}</span> <span className="text-slate-gray">באיחור</span></span>
                </Link>
              </li>
            )
          })}
          {filtered.length === 0 && <li className="px-4 py-10 text-center text-[14px] text-slate-gray">לא נמצאו משפחות מתאימות</li>}
        </ul>
      </Panel>
    </div>
  )
}
