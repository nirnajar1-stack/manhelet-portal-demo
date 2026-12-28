import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Panel } from '@/components/ui/card'
import { visibleTasks, visibleUnits } from '@/lib/access'
import { isOverdue, isTerminalTask } from '@/lib/task-queue'
import { formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'

export function UnitsList() {
  const { searchQuery, setSearchQuery, currentUser, tasks } = useApp()
  const [params] = useSearchParams()
  const intent = params.get('intent')
  const [region, setRegion] = useState('all')
  const [attentionOnly, setAttentionOnly] = useState(false)

  // Assignment-based visibility — not cosmetic sort of the full catalog
  const accessible = useMemo(
    () => visibleUnits(currentUser),
    [currentUser],
  )

  const regions = useMemo(
    () => Array.from(new Set(accessible.map((u) => u.region))),
    [accessible],
  )

  const filtered = useMemo(() => {
    let list = [...accessible]
    list.sort((a, b) => Number(b.needsAttention) - Number(a.needsAttention))
    if (region !== 'all') list = list.filter((u) => u.region === region)
    if (attentionOnly) list = list.filter((u) => u.needsAttention)
    const q = searchQuery.trim()
    if (q) {
      list = list.filter(
        (u) =>
          u.familyName.includes(q) ||
          u.region.includes(q) ||
          u.members.some((m) => m.name.includes(q)),
      )
    }
    return list
  }, [accessible, searchQuery, region, attentionOnly])

  const intentHint =
    intent === 'visit'
      ? 'בחרו יחידה לתיעוד ביקור'
      : intent === 'rehab'
        ? 'בחרו יחידה לעדכון שיקום'
        : null

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">יחידות טיפול</h1>
        <p className="page-lede">
          מוצגות רק יחידות לפי שיוך המשתמש · {accessible.length} זמינות
        </p>
        {intentHint && (
          <p className="mt-2 text-[14px] font-medium text-signal-blue">
            {intentHint}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="חיפוש משפחה / בן משפחה…"
          className="sm:max-w-sm"
        />
        <select
          className="h-10 rounded-md border border-hairline bg-pebble px-3 text-[13px]"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label="אזור"
        >
          <option value="all">כל האזורים</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            checked={attentionOnly}
            onChange={(e) => setAttentionOnly(e.target.checked)}
            className="accent-signal-blue"
          />
          דורשות התייחסות בלבד
        </label>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <ul className="divide-y divide-hairline">
          {filtered.map((u) => {
            const href =
              intent === 'visit'
                ? `/units/${u.id}?tab=visits&action=visit`
                : intent === 'rehab'
                  ? `/units/${u.id}?tab=rehab&action=rehab`
                  : `/units/${u.id}`
            const matched = searchQuery.trim()
              ? u.members.filter((member) =>
                  member.name.includes(searchQuery.trim()),
                )
              : []
            return (
              <li key={u.id} className="px-4 py-3 sm:px-5">
                <Link
                  to={href}
                  className="data-row flex flex-col gap-2 transition-colors duration-150 hover:bg-soft-cyan sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold">
                        משפחת {u.familyName}
                      </span>
                      <Badge tone="muted">{u.region}</Badge>
                      {u.needsAttention && (
                        <Badge tone="danger">דורשת התייחסות</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-slate-gray">{u.summary}</p>
                    <p className="mt-1 text-[12px] text-mist-gray">
                      {u.members.length} בני משפחה · פעילות אחרונה ·{' '}
                      {formatRelativeHe(u.lastActivityAt)}
                    </p>
                  </div>
                  <div className="flex gap-4 text-[13px] sm:text-end">
                    <div>
                      <div className="font-semibold tabular-nums">
                      {
                        visibleTasks(
                          currentUser,
                          tasks.filter((task) => task.unitId === u.id),
                        ).filter((task) => !isTerminalTask(task)).length
                      }
                    </div>
                      <div className="text-mist-gray">פתוחות</div>
                    </div>
                    <div>
                      <div
                        className={`font-semibold tabular-nums ${
                          visibleTasks(
                            currentUser,
                            tasks.filter((task) => task.unitId === u.id),
                          ).some((task) => isOverdue(task))
                            ? 'text-danger'
                            : ''
                        }`}
                      >
                        {
                          visibleTasks(
                            currentUser,
                            tasks.filter((task) => task.unitId === u.id),
                          ).filter((task) => isOverdue(task)).length
                        }
                      </div>
                      <div className="text-mist-gray">חורגות</div>
                    </div>
                  </div>
                </Link>
                {matched.map((member) => (
                  <Link
                    key={member.id}
                    to={`/units/${u.id}/people/${member.id}`}
                    className="mt-1 inline-flex text-[12px] font-semibold text-signal-blue hover:underline"
                  >
                    פתיחת תיק {member.name}
                  </Link>
                ))}
              </li>
            )
          })}
          {filtered.length === 0 && (
            <li className="px-4 py-10 text-center text-[14px] text-slate-gray">
              לא נמצאו יחידות בשיוך שלך
            </li>
          )}
        </ul>
      </Panel>
    </div>
  )
}
