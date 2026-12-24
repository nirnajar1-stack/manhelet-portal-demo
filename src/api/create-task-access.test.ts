import { beforeEach, describe, expect, it } from 'vitest'
import { createTask, fetchTasks, resetMockStores } from './stubs'

const payload = {
  title: 'בדיקת הרשאת יצירה',
  description: 'ניסיון יצירה בשכבת השמירה',
  priority: 'medium' as const,
  domain: 'דיור',
  subDomain: 'דיור זמני',
  unitId: 'unit-cohen',
  ownerId: 'u-nir',
}

beforeEach(() => {
  resetMockStores()
})

describe('createTask access', () => {
  it('lets Matam create a task', async () => {
    const before = (await fetchTasks()).length
    const task = await createTask({
      ...payload,
      creatorId: 'u-nir',
      actorUserId: 'u-nir',
    })
    expect(task.number).toMatch(/^TSK-/)
    expect((await fetchTasks()).length).toBe(before + 1)
  })

  it('rejects molecule create even when the call skips the UI', async () => {
    const before = (await fetchTasks()).length
    await expect(
      createTask({
        ...payload,
        creatorId: 'u-dana',
        ownerId: 'u-dana',
        actorUserId: 'u-dana',
      }),
    ).rejects.toThrow(/אין הרשאה ליצור משימה/)
    expect((await fetchTasks()).length).toBe(before)
  })

  it('rejects family create at the save layer', async () => {
    await expect(
      createTask({
        ...payload,
        creatorId: 'u-family-alon',
        ownerId: 'u-family-alon',
        actorUserId: 'u-family-alon',
      }),
    ).rejects.toThrow(/אין הרשאה ליצור משימה/)
  })
})
