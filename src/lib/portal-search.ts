import { units } from '@/data/mock'
import { canViewTask, canViewUnit } from '@/lib/access'
import { listGoalsForMember, resolveActorFromPortalUser } from '@/lib/rehab-workflow/store'
import type { RehabPersonalGoal } from '@/types/rehab-workflow'
import type { FamilyMember, Task, TreatmentUnit, User } from '@/types'

export interface PortalSearchResults {
  units: TreatmentUnit[]
  people: { unit: TreatmentUnit; member: FamilyMember }[]
  tasks: Task[]
  goals: { unit: TreatmentUnit; member: FamilyMember; goal: RehabPersonalGoal }[]
}

export function searchPortal(
  user: User,
  query: string,
  tasks: Task[],
): PortalSearchResults {
  const q = query.trim()
  if (!q || user.role === 'family') {
    return { units: [], people: [], tasks: [], goals: [] }
  }
  const visible = units.filter((unit) => canViewUnit(user, unit.id))
  const matchedUnits = visible.filter(
    (unit) =>
      unit.familyName.includes(q) ||
      unit.region.includes(q) ||
      unit.summary.includes(q),
  )
  const people = visible.flatMap((unit) =>
    unit.members
      .filter(
        (member) =>
          member.name.includes(q) ||
          member.relation.includes(q) ||
          unit.familyName.includes(q),
      )
      .map((member) => ({ unit, member })),
  )
  const matchedTasks = tasks.filter((task) => {
    if (!canViewTask(user, task)) return false
    const unit = units.find((item) => item.id === task.unitId)
    const member = unit?.members.find((item) => item.id === task.memberId)
    return (
      task.title.includes(q) ||
      task.number.includes(q) ||
      task.description.includes(q) ||
      (unit?.familyName.includes(q) ?? false) ||
      (member?.name.includes(q) ?? false)
    )
  })
  const actor = resolveActorFromPortalUser(user)
  const goals = visible.flatMap((unit) =>
    unit.members.flatMap((member) => {
      try {
        return listGoalsForMember(member.id, actor)
          .filter((goal) => goal.nameHe.includes(q) || member.name.includes(q))
          .map((goal) => ({ unit, member, goal }))
      } catch {
        return []
      }
    }),
  )
  return {
    goals: goals.slice(0, 6),
    units: matchedUnits.slice(0, 8),
    people: people.slice(0, 8),
    tasks: matchedTasks.slice(0, 8),
  }
}
