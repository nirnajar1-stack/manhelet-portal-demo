import { afterEach, expect, it, vi } from 'vitest'
import { fetchChatter, postChatter, resetMockStores } from '@/api/stubs'
import { isOverdue, todayIso } from '@/lib/task-queue'
import { formatRelativeHe } from '@/lib/utils'
import { tasks } from '@/data/mock'

afterEach(() => {
  vi.useRealTimers()
  resetMockStores()
})

it('keeps demo time on 29.12.2026 when the machine clock is later', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-06-01T12:00:00'))
  expect(todayIso()).toBe('2026-12-29')
  expect(isOverdue(tasks.find((t) => t.id === 't-1002')!)).toBe(false)
  expect(formatRelativeHe('2026-12-28T10:00:00')).toBe('אתמול')
  for (const body of ['א', 'ב']) await postChatter({ taskId: 't-1002', authorId: 'u-nir', body, visibility: 'shared' })
  const [a, b] = (await fetchChatter('t-1002', 'u-nir')).slice(-2)
  expect(a.createdAt.startsWith('2026-12-29')).toBe(true)
  expect(a.id).not.toBe(b.id)
  expect(b.createdAt > a.createdAt).toBe(true)
})
