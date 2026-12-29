import { now as clockNow } from '@/lib/demo-clock'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ActivityAffiliationControl } from '@/components/rehab/ActivityAffiliationControl'
import { RehabStageSelector } from '@/components/rehab/RehabStageSelector'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input, Textarea } from '@/components/ui/input'
import { Columns, Empty, PageHeader, Proposal, Section, Pending } from '@/components/work/WorkUi'
import { createVisit } from '@/api/stubs'
import { canRecordVisit, visibleUnits } from '@/lib/access'
import { getGoal, getStage } from '@/lib/rehab-workflow/store'
import { todayIso } from '@/lib/task-queue'
import { cn, formatDateHe } from '@/lib/utils'
import { splitVisits, useVisits } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { ActivityAffiliation } from '@/types'

const VISIT_TYPES = ['ביקור בית', 'פגישה במשרד', 'שיחת מעקב']
const MODES = ['פיזי', 'טלפון', 'וידאו']
const selectCls = 'h-11 w-full rounded-[10px] border border-hairline bg-soft-cyan px-3 text-[14px]'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="block text-[13px] font-semibold">{label}</span>
      {children}
    </label>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-3 border-t border-hairline pt-5 first:border-0 first:pt-0">
      <legend className="float-start mb-3 flex w-full items-center gap-2 text-[16px] font-semibold">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink-navy text-[12px] text-paper">{n}</span>
        {title}
      </legend>
      <div className="clear-both space-y-3">{children}</div>
    </fieldset>
  )
}

export function VisitCreate() {
  const { currentUser, showToast } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const units = useMemo(() => visibleUnits(currentUser), [currentUser])
  const origin = units.find((u) => u.id === params.get('unitId'))
  const originMember = origin?.members.find((m) => m.id === params.get('memberId'))
  const originStage = params.get('rehabStageId') ? getStage(params.get('rehabStageId')!) : undefined
  const originGoal = originStage ? getGoal(originStage.personalGoalId) : undefined
  const [unitId, setUnitId] = useState(origin?.id ?? '')
  const unit = units.find((u) => u.id === unitId)
  const [memberId, setMemberId] = useState(originMember?.id ?? '')
  const [date, setDate] = useState(todayIso())
  const [timeHe, setTimeHe] = useState(() => clockNow().toTimeString().slice(0, 5))
  const [visitTypeHe, setVisitTypeHe] = useState(VISIT_TYPES[0])
  const [modeHe, setModeHe] = useState(MODES[0])
  const [participantIds, setParticipantIds] = useState<string[]>([])
  const [summary, setSummary] = useState('')
  const [followUpHe, setFollowUpHe] = useState('')
  const [affiliation, setAffiliation] = useState<ActivityAffiliation>((params.get('affiliation') as ActivityAffiliation) || 'routine')
  const [primaryStageId, setPrimaryStageId] = useState<string | undefined>(originStage?.id)
  const [secondaryStageIds, setSecondaryStageIds] = useState<string[]>([])
  const [includeInactive, setIncludeInactive] = useState(Boolean(originStage))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const { visits } = useVisits(unit ? [unit.id] : [], currentUser.id)

  if (!canRecordVisit(currentUser)) {
    return <Navigate to={currentUser.role === 'molecule' ? '/molecule' : '/'} replace />
  }

  const back =
    originGoal && originStage
      ? { label: originGoal.nameHe, to: `/rehab/goals/${originGoal.id}?stage=${originStage.id}` }
      : origin && originMember
        ? { label: originMember.name, to: `/units/${origin.id}/people/${originMember.id}` }
        : origin
          ? { label: `משפחת ${origin.familyName}`, to: `/units/${origin.id}` }
          : { label: 'ביקורים', to: '/visits' }

  const members = unit?.members ?? []
  const primary = members.find((m) => m.id === memberId)
  const previous = splitVisits(visits).past.slice(0, 2)

  function resetStages() {
    setPrimaryStageId(undefined)
    setSecondaryStageIds([])
  }

  async function onSave() {
    setError(null)
    if (!unit) return setError('יש לבחור משפחה')
    if (!memberId) return setError('יש לבחור את האדם שעבורו התקיים הביקור')
    if (!date) return setError('יש לבחור תאריך')
    if (date > todayIso()) return setError('אפשר לתעד רק ביקור שכבר התקיים. יש לבחור תאריך עד היום.')
    if (affiliation === 'rehab' && !primaryStageId) return setError('בביקור שיקומי יש לבחור שלב שיקום')
    if (!summary.trim()) return setError('יש לכתוב סיכום לביקור')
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
      showToast('הביקור נשמר')
      navigate(`/units/${unitId}/visits/${created.id}`, { replace: true, state: { saved: true } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שמירת הביקור נכשלה')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-stack">
      <PageHeader crumbs={[back, { label: 'תיעוד ביקור' }]} title="תיעוד ביקור" lede="תיעוד של ביקור או שיחה שכבר התקיימו" />
      <Pending>מבנה טופס הביקור, סוגי הביקור ואופן הקישור לשיקום.</Pending>
      <Columns
        main={
          <Panel className="space-y-5">
            <Step n={1} title="עם מי נפגשת">
              <Field label="משפחה">
                <select className={selectCls} value={unitId} onChange={(e) => { setUnitId(e.target.value); setMemberId(''); setParticipantIds([]); resetStages(); setError(null) }}>
                  <option value="">בחירת משפחה</option>
                  {units.map((item) => <option key={item.id} value={item.id}>משפחת {item.familyName}</option>)}
                </select>
              </Field>
              {unit && (
                <div role="radiogroup" aria-label="האדם שעבורו התקיים הביקור">
                  <p className="mb-1.5 text-[13px] font-semibold">עבור מי התקיים הביקור</p>
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => (
                      <label key={m.id} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-[14px]', m.id === memberId ? 'border-ink-navy bg-info-wash font-semibold' : 'border-hairline')}>
                        <input type="radio" name="primary" className="accent-ink-navy" checked={m.id === memberId} onChange={() => { setMemberId(m.id); resetStages(); setError(null) }} />
                        {m.name} <span className="text-[12px] font-normal text-slate-gray">{m.relation}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {primary && members.length > 1 && (
                <div role="group" aria-label="משתתפים נוספים">
                  <p className="mb-1.5 text-[13px] font-semibold">מי עוד השתתף <span className="font-normal text-slate-gray">(לא חובה)</span></p>
                  <div className="flex flex-wrap gap-2">
                    {members.filter((m) => m.id !== memberId).map((m) => {
                      const on = participantIds.includes(m.id)
                      return (
                        <label key={m.id} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-[14px]', on ? 'border-ink-navy bg-info-wash' : 'border-hairline')}>
                          <input type="checkbox" className="accent-ink-navy" checked={on} onChange={() => setParticipantIds((prev) => (on ? prev.filter((id) => id !== m.id) : [...prev, m.id]))} />
                          {m.name}
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </Step>

            <Step n={2} title="מתי ואיך">
              <div className="grid grid-cols-2 gap-3">
                <Field label="תאריך"><Input className="h-11" type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="שעה"><Input className="h-11" type="time" value={timeHe} onChange={(e) => setTimeHe(e.target.value)} /></Field>
                <Field label="סוג">
                  <select className={selectCls} value={visitTypeHe} onChange={(e) => { setVisitTypeHe(e.target.value); setModeHe(e.target.value === 'שיחת מעקב' ? 'טלפון' : 'פיזי') }}>
                    {VISIT_TYPES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </Field>
                <Field label="אופן קיום">
                  <select className={selectCls} value={modeHe} onChange={(e) => setModeHe(e.target.value)}>
                    {MODES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </Field>
              </div>
            </Step>

            <Step n={3} title="קשר לשיקום">
              <ActivityAffiliationControl
                value={affiliation}
                onChange={(next) => { setAffiliation(next); if (next === 'routine') resetStages() }}
                routineLabel="ביקור שוטף"
                rehabLabel="ביקור שיקומי"
              />
              {affiliation === 'rehab' && (
                <div className="space-y-3 rounded-xl border border-hairline p-4">
                  {primary && unit ? (
                    <>
                      <h3 className="text-[14px] font-semibold">באיזה שלב של {primary.name} עסק הביקור?</h3>
                      <RehabStageSelector
                        memberId={memberId}
                        primaryStageId={primaryStageId}
                        secondaryStageIds={secondaryStageIds}
                        includeInactive={includeInactive}
                        onIncludeInactiveChange={setIncludeInactive}
                        onPrimaryChange={setPrimaryStageId}
                        onSecondaryChange={setSecondaryStageIds}
                        emptyHref={`/units/${unit.id}?tab=rehab&memberId=${memberId}`}
                      />
                    </>
                  ) : (
                    <p className="text-[13px] text-slate-gray">כדי לבחור שלב יש לבחור קודם עבור מי התקיים הביקור.</p>
                  )}
                </div>
              )}
            </Step>

            <Step n={4} title="סיכום">
              <Textarea aria-label="סיכום הביקור" className="min-h-32" value={summary} onChange={(e) => { setSummary(e.target.value); setError(null) }} placeholder="על מה דיברתם, מה המצב כעת ומה סוכם?" />
              <Proposal title="פעולות המשך" note="שדה נפרד למה שצריך לקרות אחרי הביקור. הוא נשמר כטקסט בלבד.">
                <Textarea aria-label="פעולות המשך" className="min-h-16 bg-paper" value={followUpHe} onChange={(e) => setFollowUpHe(e.target.value)} />
              </Proposal>
            </Step>

            {error && <p className="rounded-lg bg-danger-bg px-3 py-2 text-[14px] text-danger" role="alert">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button size="lg" disabled={saving} onClick={() => void onSave()}>{saving ? 'שומר…' : 'שמירת ביקור'}</Button>
              <Button asChild size="lg" variant="outline"><Link to={back.to}>ביטול</Link></Button>
            </div>
          </Panel>
        }
        side={
          unit ? (
            <Section title="ביקורים קודמים">
              {previous.length === 0 ? <Empty>זה הביקור הראשון שמתועד למשפחה</Empty> : previous.map((v) => (
                  <div key={v.id} className="px-4 py-3 sm:px-5">
                    <div className="text-[13px] font-semibold">{formatDateHe(v.date)} · {v.visitTypeHe ?? 'ביקור'}</div>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-gray">{v.summary}</p>
                  </div>
                ))}
            </Section>
          ) : (
            <Section title="ביקורים קודמים"><Empty>אחרי בחירת משפחה יוצגו כאן הביקורים האחרונים</Empty></Section>
          )
        }
      />
    </div>
  )
}
