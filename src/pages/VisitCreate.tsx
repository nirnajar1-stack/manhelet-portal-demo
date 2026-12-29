import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ActivityAffiliationControl } from '@/components/rehab/ActivityAffiliationControl'
import { RehabStageSelector } from '@/components/rehab/RehabStageSelector'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input, Textarea } from '@/components/ui/input'
import { createVisit } from '@/api/stubs'
import { getUnit } from '@/data/mock'
import { canRecordVisit, canViewUnit, visibleUnits } from '@/lib/access'
import { useApp } from '@/state/AppContext'
import type { ActivityAffiliation } from '@/types'

const VISIT_TYPES = ['ביקור בית', 'פגישה במשרד', 'שיחת מעקב']
const MODES = ['פיזי', 'טלפון', 'וידאו']

export function VisitCreate() {
  const { currentUser, showToast } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const [unitId, setUnitId] = useState(params.get('unitId') ?? units[0]?.id ?? '')
  const unit = unitId ? getUnit(unitId) : undefined
  const [memberId, setMemberId] = useState(params.get('memberId') ?? '')
  const [date, setDate] = useState('2026-12-29')
  const [timeHe, setTimeHe] = useState('10:00')
  const [visitTypeHe, setVisitTypeHe] = useState(VISIT_TYPES[0])
  const [modeHe, setModeHe] = useState(MODES[0])
  const [participantIds, setParticipantIds] = useState<string[]>([])
  const [summary, setSummary] = useState('')
  const [followUpHe, setFollowUpHe] = useState('')
  const [affiliation, setAffiliation] = useState<ActivityAffiliation>(
    (params.get('affiliation') as ActivityAffiliation) || 'routine',
  )
  const [primaryStageId, setPrimaryStageId] = useState<string | undefined>(
    params.get('rehabStageId') || undefined,
  )
  const [secondaryStageIds, setSecondaryStageIds] = useState<string[]>([])
  const [includeInactive, setIncludeInactive] = useState(Boolean(params.get('rehabStageId')))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!canRecordVisit(currentUser)) {
    return <Navigate to={currentUser.role === 'molecule' ? '/molecule' : '/'} replace />
  }

  const members = unit?.members ?? []

  function toggleParticipant(id: string) {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  async function onSave() {
    setError(null)
    if (!unitId || !canViewUnit(currentUser, unitId)) {
      setError('יש לבחור יחידת טיפול מורשית')
      return
    }
    if (!memberId) {
      setError('יש לבחור אדם ראשי')
      return
    }
    if (!summary.trim()) {
      setError('נדרש סיכום לביקור')
      return
    }
    if (affiliation === 'rehab' && !primaryStageId) {
      setError('ביקור שיקומי מחייב בחירת שלב שיקום')
      return
    }
    setSaving(true)
    try {
      const created = await createVisit({
        unitId,
        summary: summary.trim(),
        visitedBy: currentUser.name,
        memberId,
        activityAffiliation: affiliation,
        rehabPrimaryStageId: affiliation === 'rehab' ? primaryStageId : undefined,
        rehabSecondaryStageIds: affiliation === 'rehab' ? secondaryStageIds : undefined,
        participantMemberIds: participantIds,
        visitTypeHe,
        timeHe,
        modeHe,
        followUpHe,
        date,
        actorUserId: currentUser.id,
      })
      showToast('הביקור נשמר בתיק')
      navigate(`/units/${unitId}/visits/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שמירת הביקור נכשלה')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-stack">
      <div className="text-[12px] text-slate-gray">
        <Link to="/visits" className="hover:text-ink-navy">
          ביקורים
        </Link>
        <span className="mx-1">/</span>
        <span>תיעוד ביקור</span>
      </div>
      <div>
        <h1 className="page-title">תיעוד ביקור</h1>
        <p className="page-lede">בחרו את היחידה, את האדם ואת מה שנעשה בביקור.</p>
      </div>

      <Panel className="space-y-5">
        <section className="grid gap-3 lg:grid-cols-2">
          <h2 className="text-[16px] font-semibold lg:col-span-2">מי ומתי</h2>
        <label className="block space-y-1.5">
          <span className="text-[13px] font-semibold">יחידת טיפול</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={unitId}
            onChange={(event) => {
              setUnitId(event.target.value)
              setMemberId('')
              setParticipantIds([])
              setPrimaryStageId(undefined)
              setSecondaryStageIds([])
            }}
          >
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                משפחת {item.familyName}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-[13px] font-semibold">אדם ראשי</span>
          <select
            className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
            value={memberId}
            onChange={(event) => {
              setMemberId(event.target.value)
              setPrimaryStageId(undefined)
              setSecondaryStageIds([])
            }}
          >
            <option value="">בחרו…</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name} · {member.relation}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold">תאריך</span>
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold">שעה</span>
            <Input type="time" value={timeHe} onChange={(event) => setTimeHe(event.target.value)} />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold">סוג ביקור</span>
            <select
              className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
              value={visitTypeHe}
              onChange={(event) => setVisitTypeHe(event.target.value)}
            >
              {VISIT_TYPES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold">אופן קיום</span>
            <select
              className="h-11 w-full rounded-[10px] border border-hairline bg-pebble px-3 text-[14px]"
              value={modeHe}
              onChange={(event) => setModeHe(event.target.value)}
            >
              {MODES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>
        </section>

        <section className="space-y-3 border-t border-hairline pt-5">
          <h2 className="text-[16px] font-semibold">משתתפים</h2>
          {members.map((member) => {
            const primary = member.id === memberId
            return (
              <label key={member.id} className="flex min-h-11 items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  checked={primary || participantIds.includes(member.id)}
                  disabled={primary}
                  onChange={() => toggleParticipant(member.id)}
                />
                {member.name}
                {primary ? ' · אדם ראשי' : ''}
              </label>
            )
          })}
        </section>

        <section className="space-y-3 border-t border-hairline pt-5">
          <h2 className="text-[16px] font-semibold">שיוך</h2>
        <div className="space-y-1.5">
          <span className="text-[13px] font-semibold">שיוך הפעילות</span>
          <ActivityAffiliationControl
            value={affiliation}
            onChange={(next) => {
              setAffiliation(next)
              if (next === 'routine') {
                setPrimaryStageId(undefined)
                setSecondaryStageIds([])
              }
            }}
            routineLabel="פעילות שוטפת"
            rehabLabel="פעילות שיקומית"
          />
        </div>

        {affiliation === 'rehab' && (
          <div className="space-y-3 rounded-xl border border-hairline p-4">
            <h2 className="text-[14px] font-semibold">שלב שיקום של האדם הראשי</h2>
            {memberId ? (
              <RehabStageSelector
                memberId={memberId}
                primaryStageId={primaryStageId}
                secondaryStageIds={secondaryStageIds}
                includeInactive={includeInactive}
                onIncludeInactiveChange={setIncludeInactive}
                onPrimaryChange={setPrimaryStageId}
                onSecondaryChange={setSecondaryStageIds}
                emptyHref={unit ? `/units/${unit.id}?tab=rehab` : '/units'}
              />
            ) : (
              <p className="text-[13px] text-slate-gray">בחרו אדם ראשי כדי לראות שלבים מותרים.</p>
            )}
          </div>
        )}
        </section>

        <section className="space-y-4 border-t border-hairline pt-5">
          <h2 className="text-[16px] font-semibold">סיכום</h2>
        <label className="block space-y-1.5">
          <span className="text-[13px] font-semibold">סיכום הביקור</span>
          <Textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="מה נעשה בביקור ומה המצב כעת"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[13px] font-semibold">פעולות המשך והתחייבויות · הצעה, טרם אושר</span>
          <Textarea
            value={followUpHe}
            onChange={(event) => setFollowUpHe(event.target.value)}
            placeholder="מה צריך לקרות אחרי הביקור"
          />
        </label>
        </section>

        {error && (
          <p className="text-[13px] text-danger" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" disabled={saving} onClick={() => void onSave()}>
            {saving ? 'שומר…' : 'שמירת ביקור'}
          </Button>
          <Link
            to="/visits"
            className="inline-flex min-h-11 items-center rounded-md border border-hairline px-3 text-[13px] font-semibold"
          >
            ביטול
          </Link>
        </div>
      </Panel>
    </div>
  )
}
