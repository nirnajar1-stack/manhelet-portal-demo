import { describe, expect, it } from 'vitest'
import { tasks } from '@/data/mock'
import {
  countTaskView,
  isWaitingOnUser,
  needsTreatment,
  selectTaskRows,
} from './task-queue'
import type { Task } from '@/types'

const today = '2026-12-28'

function sample(overrides: Partial<Task>): Task {
  return {
    id: 't-x',
    number: 'TSK-X',
    title: 'בדיקה',
    description: 'תיאור',
    status: 'open',
    needsAttention: false,
    priority: 'medium',
    domain: 'דיור',
    subDomain: 'זמני',
    unitId: 'unit-cohen',
    ownerId: 'u-nir',
    creatorId: 'u-nir',
    participantIds: [],
    waitingOnIds: [],
    updatedAt: '2026-11-01T10:00:00',
    createdAt: '2026-10-01T10:00:00',
    hasNewReply: false,
    lastActivity: 'נוצרה',
    ...overrides,
  }
}

describe('task queue', () => {
  it('keeps completed and closed tasks out of the treatment view', () => {
    const done = sample({
      status: 'done',
      priority: 'urgent',
      needsAttention: true,
      hasNewReply: true,
      dueDate: '2026-11-01',
    })
    expect(needsTreatment(done, { today })).toBe(false)
  })

  it('matches each view count to the rows that view returns', () => {
    const filters = { seenReplyIds: new Set<string>() }
    const namesOf = () => ({})
    for (const view of ['treatment', 'open', 'waiting', 'done', 'all'] as const) {
      const rows = selectTaskRows(tasks, {
        view,
        filters,
        query: '',
        sort: 'updated',
        dir: 'desc',
        today,
        namesOf,
      })
      expect(
        countTaskView(tasks, view, { filters, query: '', today, namesOf }),
      ).toBe(rows.length)
    }
  })

  it('searches title, number, description, person and unit', () => {
    const task = sample({
      title: 'תיאום דיור',
      number: 'TSK-1001',
      description: 'אישור זמני',
      memberId: 'm-cohen-1',
    })
    const rows = selectTaskRows([task], {
      view: 'all',
      filters: {},
      query: 'יואב',
      sort: 'updated',
      dir: 'desc',
      namesOf: () => ({ unit: 'כהן', member: 'יואב כהן' }),
    })
    expect(rows).toHaveLength(1)
    expect(
      selectTaskRows([task], {
        view: 'all',
        filters: {},
        query: 'אין התאמה',
        sort: 'updated',
        dir: 'desc',
        namesOf: () => ({ unit: 'כהן', member: 'יואב כהן' }),
      }),
    ).toHaveLength(0)
  })

  it('sorts by due date and leaves tasks without a due date last', () => {
    const later = sample({ id: 'b', dueDate: '2026-12-01' })
    const sooner = sample({ id: 'a', dueDate: '2026-11-01' })
    const none = sample({ id: 'c' })
    const rows = selectTaskRows([later, none, sooner], {
      view: 'all',
      filters: {},
      query: '',
      sort: 'due',
      dir: 'asc',
      namesOf: () => ({}),
    })
    expect(rows.map((task) => task.id)).toEqual(['a', 'b', 'c'])
  })

  it('drops a closed task from waiting-for-me', () => {
    const closed = sample({
      status: 'done',
      waitingOnIds: ['u-dana'],
    })
    expect(isWaitingOnUser(closed, 'u-dana')).toBe(false)
  })
})
