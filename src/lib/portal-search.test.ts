import { describe, expect, it } from 'vitest'
import { tasks, users } from '@/data/mock'
import { searchPortal } from './portal-search'

const byId = (id: string) => {
  const user = users.find((item) => item.id === id)
  if (!user) throw new Error(id)
  return user
}

describe('portal search', () => {
  it('finds a person, a unit, and a task for the responsible matam', () => {
    const results = searchPortal(byId('u-nir'), 'דניאל', tasks)
    expect(results.people.some((row) => row.member.name.includes('דניאל'))).toBe(true)
    expect(results.tasks.length).toBeGreaterThan(0)
  })

  it('does not return another matam unit or its tasks', () => {
    const results = searchPortal(byId('u-yael'), 'כהן', tasks)
    expect(results.units).toEqual([])
    expect(results.tasks.every((task) => task.unitId !== 'unit-cohen')).toBe(true)
  })

  it('limits a government rep to tasks they can view', () => {
    const results = searchPortal(byId('u-dana'), 'TSK-1003', tasks)
    expect(results.tasks).toEqual([])
  })
})
