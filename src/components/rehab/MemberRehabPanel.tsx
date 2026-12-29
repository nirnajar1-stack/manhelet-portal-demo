import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AddGoalDrawer } from '@/components/rehab/AddGoalDrawer'
import { Button } from '@/components/ui/button'
import { Empty, GoalRow, Section } from '@/components/work/WorkUi'
import { canWriteRehabMember, resolveActorFromPortalUser } from '@/lib/rehab-workflow/store'
import { cn } from '@/lib/utils'
import { goalSummary, goalsFor } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { FamilyMember } from '@/types'

interface Props {
  unitId: string
  members: FamilyMember[]
  initialMemberId?: string
}

export function MemberRehabPanel({ unitId, members, initialMemberId }: Props) {
  const { currentUser, showToast } = useApp()
  const navigate = useNavigate()
  const actor = useMemo(() => resolveActorFromPortalUser(currentUser), [currentUser])
  const [memberId, setMemberId] = useState(
    initialMemberId && members.some((m) => m.id === initialMemberId)
      ? initialMemberId
      : ((members.find((m) => goalsFor(m.id, currentUser).length > 0) ?? members[0])?.id ?? ''),
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const member = members.find((m) => m.id === memberId)
  const canWrite = Boolean(memberId) && canWriteRehabMember(actor, memberId)
  const goals = goalsFor(memberId, currentUser).map((g) => goalSummary(g, currentUser))
  const active = goals.filter((g) => g.goal.mgmtStatus === 'active')
  const other = goals.filter((g) => g.goal.mgmtStatus !== 'active')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="בחירת בן משפחה">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === memberId}
              onClick={() => setMemberId(m.id)}
              className={cn('min-h-10 rounded-[10px] border px-3 text-[14px] font-medium', m.id === memberId ? 'border-ink-navy bg-ink-navy text-paper' : 'border-hairline bg-paper')}
            >
              {m.name} ({goalsFor(m.id, currentUser).length})
            </button>
          ))}
        </div>
        {canWrite && <Button variant="outline" onClick={() => setDrawerOpen(true)}>הוספת מטרת שיקום</Button>}
      </div>
      <Section title={`מטרות פעילות של ${member?.name ?? ''}`} count={active.length}>
        {active.length === 0 ? <Empty>אין מטרות שיקום פעילות</Empty> : active.map((g) => <GoalRow key={g.goal.id} summary={g} />)}
      </Section>
      {other.length > 0 && (
        <Section title="מטרות מושהות וסגורות" count={other.length}>
          {other.map((g) => <GoalRow key={g.goal.id} summary={g} />)}
        </Section>
      )}
      <AddGoalDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        unitId={unitId}
        memberId={memberId}
        memberName={member?.name ?? ''}
        actor={actor}
        onCreated={(goalId) => {
          showToast('מטרת השיקום נוצרה')
          setDrawerOpen(false)
          navigate(`/rehab/goals/${goalId}`)
        }}
      />
    </div>
  )
}
