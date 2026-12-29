import { beforeEach, describe, expect, it } from 'vitest'
import {
  createVisit,
  fetchNotifications,
  fetchTasks,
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

  it('returns only tasks the viewer may open', async () => {
    const dana = await fetchTasks('u-dana')
    expect(dana.some((task) => task.id === 't-1003')).toBe(false)
    expect(dana.some((task) => task.id === 't-1001')).toBe(true)
    const yael = await fetchTasks('u-yael')
    expect(yael.every((task) => task.unitId === 'unit-azulai')).toBe(true)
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

  it('rejects a visit participant who is not in the care unit', async () => {
    await expect(
      createVisit({
        unitId: 'unit-cohen',
        summary: 'סיכום ביקור עם משתתף זר',
        visitedBy: 'ניר נ.',
        memberId: 'm-cohen-1',
        participantMemberIds: ['m-miz-1'],
        actorUserId: 'u-nir',
      }),
    ).rejects.toThrow(/משתתף/)
  })

  it('includes the primary person among visit participants', async () => {
    const created = await createVisit({
      unitId: 'unit-cohen',
      summary: 'סיכום ביקור עם אדם ראשי',
      visitedBy: 'ניר נ.',
      memberId: 'm-cohen-1',
      participantMemberIds: ['m-cohen-2'],
      actorUserId: 'u-nir',
    })
    expect(created.participantMemberIds).toEqual(['m-cohen-1', 'm-cohen-2'])
  })

  it('rejects a rehab stage that belongs to another person', async () => {
    await expect(
      createVisit({
        unitId: 'unit-mizrahi',
        summary: 'ביקור שיקומי עם שלב של אדם אחר',
        visitedBy: 'ניר נ.',
        memberId: 'm-miz-2',
        activityAffiliation: 'rehab',
        rehabPrimaryStageId: 'ps-dan-e-2',
        actorUserId: 'u-nir',
      }),
    ).rejects.toThrow(/שלב|בן המשפחה|שייך/)
  })

  it('does not let a government representative record a visit', async () => {
    await expect(
      createVisit({
        unitId: 'unit-mizrahi',
        summary: 'ניסיון תיעוד ביקור של נציגה',
        visitedBy: 'דנה ל.',
        actorUserId: 'u-dana',
      }),
    ).rejects.toThrow(/הרשאה/)
  })
})
