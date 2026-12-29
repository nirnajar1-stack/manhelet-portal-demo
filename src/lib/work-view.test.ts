import { describe, expect, it } from 'vitest'
import { fetchTasks } from '@/api/stubs'
import { chatterSeed, tasks, users } from '@/data/mock'
import { filterChatterForUser } from '@/lib/access'
import { searchPortal } from '@/lib/portal-search'
import { compareTasks, taskInView } from '@/lib/task-queue'
import { taskReasons, buildActivity, goalSummary, goalsFor } from '@/lib/work-view'

const nir = users.find((u) => u.id === 'u-nir')!
const dana = users.find((u) => u.id === 'u-dana')!
const t1001 = tasks.find((t) => t.id === 't-1001')!

describe('work view', () => {
  it('keeps the attention flag visible where it can be toggled', () => {
    const urgent = { ...t1001, priority: 'urgent' as const, needsAttention: true }
    const labels = (u: typeof nir, flag: boolean) => taskReasons(urgent, u, undefined, flag).map((x) => x.label)
    expect(labels(nir, true)).toContain('דורש טיפול')
    expect(labels(nir, false)).not.toContain('דורש טיפול')
    expect(labels(dana, true)).not.toContain('דורש טיפול')
  })

  it('shows each reply once and skips planned visits', () => {
    const messages = filterChatterForUser(dana, chatterSeed.filter((m) => m.taskId === 't-1001'))
    const items = buildActivity({
      tasks: [t1001],
      messages,
      visits: [{ id: 'v', unitId: 'unit-cohen', date: '2027-01-01', summary: 'x', visitedBy: 'y', status: 'planned' }],
    })
    expect(items.map((i) => i.id)).toEqual(['ch-2', 'ch-1'])
  })

  it('keeps internal rehab blockers out of the representative summary', () => {
    const goal = goalsFor('m-miz-1', nir).find((g) => g.id === 'pg-dan-emp')!
    expect(goalSummary(goal, nir).blocker).toBeDefined()
    expect(goalSummary(goal, dana).blocker).toBeUndefined()
  })

  it('does not flag a representative own reply as new', async () => {
    expect((await fetchTasks('u-dana')).find((t) => t.id === 't-1001')?.hasNewReply).toBe(false)
    expect((await fetchTasks('u-nir')).find((t) => t.id === 't-1001')?.hasNewReply).toBe(true)
  })

  it('scopes rehab goal search and the assigned-to-me view', () => {
    expect(searchPortal(nir, 'תעסוקה', tasks).goals.length).toBeGreaterThan(0)
    expect(searchPortal(users.find((u) => u.id === 'u-yael')!, 'תעסוקה', tasks).goals).toEqual([])
    expect(taskInView(t1001, 'mine', { viewerId: 'u-dana' })).toBe(true)
    expect(taskInView(t1001, 'mine', { viewerId: 'u-avi' })).toBe(false)
    const calm = { ...t1001, dueDate: undefined, needsAttention: false, hasNewReply: false, priority: 'low' as const }
    expect(compareTasks(t1001, calm, 'urgency', 'desc')).toBeLessThan(0)
  })
})
