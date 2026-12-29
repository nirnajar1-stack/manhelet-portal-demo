import { beforeEach, describe, expect, it } from 'vitest'
import {
  closeTaskWithDocumentation,
  fetchChatter,
  fetchTask,
  postChatter,
  resetMockStores,
  setTaskNeedsAttention,
  updateTaskStatus,
} from './stubs'

beforeEach(() => {
  resetMockStores()
})

describe('task action permissions', () => {
  it('hides a task and its chatter from a user outside the caseload', async () => {
    expect(await fetchTask('t-1003', 'u-dana')).toBeUndefined()
    expect(await fetchChatter('t-1003', 'u-dana')).toEqual([])
    await expect(
      postChatter({
        taskId: 't-1003',
        authorId: 'u-dana',
        body: 'ניסיון תגובה',
        visibility: 'shared',
      }),
    ).rejects.toThrow(/אין הרשאה/)
  })

  it('does not let a molecule post an internal reply or close a task', async () => {
    await expect(
      postChatter({
        taskId: 't-1001',
        authorId: 'u-dana',
        body: 'תגובה פנימית',
        visibility: 'internal',
      }),
    ).rejects.toThrow(/פנימית/)
    await expect(
      closeTaskWithDocumentation({
        taskId: 't-1001',
        authorId: 'u-dana',
        documentation: 'תיעוד ארוך מספיק לסגירת המשימה',
      }),
    ).rejects.toThrow(/אין הרשאה לסגור/)
    await expect(
      updateTaskStatus('t-1001', 'in_progress', { actorId: 'u-dana' }),
    ).rejects.toThrow(/אין הרשאה לשנות סטטוס/)
    await expect(
      updateTaskStatus('t-1001', 'in_progress', { actorId: 'u-nir' }),
    ).rejects.toThrow(/הכרעה 12/)
    await expect(
      setTaskNeedsAttention('t-1001', false, 'u-dana'),
    ).rejects.toThrow(/אין הרשאה/)
  })

  it('closes only with documentation and clears the new-reply flag', async () => {
    await expect(
      closeTaskWithDocumentation({
        taskId: 't-1001',
        authorId: 'u-nir',
        documentation: 'קצר',
      }),
    ).rejects.toThrow(/20/)
    const closed = await closeTaskWithDocumentation({
      taskId: 't-1001',
      authorId: 'u-nir',
      documentation: 'הטיפול הושלם והמשפחה עודכנה בסיכום.',
      visibility: 'internal',
    })
    expect(closed?.status).toBe('done')
    expect(closed?.hasNewReply).toBe(false)
    expect(closed?.needsAttention).toBe(false)
  })

  it('records a reply without forcing the attention flag', async () => {
    const before = await fetchTask('t-1002')
    await postChatter({
      taskId: 't-1002',
      authorId: 'u-nir',
      body: 'עדכון של המת״ם',
      visibility: 'shared',
    })
    const after = await fetchTask('t-1002')
    expect(after?.hasNewReply).toBe(true)
    expect(after?.needsAttention).toBe(before?.needsAttention)
  })
})
