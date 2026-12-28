import { beforeEach, describe, expect, it } from 'vitest'
import {
  createVisit,
  fetchNotifications,
  fetchUnitExtras,
  resetMockStores,
} from './stubs'

beforeEach(() => {
  resetMockStores()
})

describe('portal scope', () => {
  it('hides a task alert from a user who cannot open the task', async () => {
    const yael = await fetchNotifications('u-yael')
    expect(yael.some((item) => item.href === '/tasks/t-1001')).toBe(false)
    const nir = await fetchNotifications('u-nir')
    expect(nir.some((item) => item.href === '/tasks/t-1001')).toBe(true)
  })

  it('rejects unit extras and visits outside the user scope', async () => {
    await expect(fetchUnitExtras('unit-cohen', 'u-yael')).rejects.toThrow(/הרשאה/)
    await expect(
      createVisit({
        unitId: 'unit-cohen',
        summary: 'סיכום ביקור לבדיקת הרשאה',
        visitedBy: 'יעל כ.',
        actorUserId: 'u-yael',
      }),
    ).rejects.toThrow(/הרשאה/)
  })
})
