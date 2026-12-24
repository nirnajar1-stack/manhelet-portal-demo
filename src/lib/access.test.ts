import { describe, expect, it } from 'vitest'
import { users } from '@/data/mock'
import { canCreateTask } from './access'

const byId = (id: string) => {
  const user = users.find((u) => u.id === id)
  if (!user) throw new Error(`missing user ${id}`)
  return user
}

describe('canCreateTask', () => {
  it('allows Matam and blocks molecule and family', () => {
    expect(canCreateTask(byId('u-nir'))).toBe(true)
    expect(canCreateTask(byId('u-yael'))).toBe(true)
    expect(canCreateTask(byId('u-dana'))).toBe(false)
    expect(canCreateTask(byId('u-avi'))).toBe(false)
    expect(canCreateTask(byId('u-family-alon'))).toBe(false)
  })
})
