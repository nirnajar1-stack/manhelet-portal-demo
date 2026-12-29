import { describe, expect, it } from 'vitest'
import { groupGovHome, groupMatamHome } from './home-queues'
import type { Task } from '@/types'

function task(overrides: Partial<Task>): Task {
  return {
    id: 't',
    number: 'TSK',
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
    updatedAt: '2026-12-28T10:00:00',
    createdAt: '2026-12-20T10:00:00',
    hasNewReply: false,
    lastActivity: 'נוצרה',
    ...overrides,
  }
}

describe('home queues', () => {
  it('counts tasks waiting on others even when they are also overdue', () => {
    const groups = groupMatamHome(
      [
        task({
          id: 'wait',
          status: 'waiting',
          waitingOnIds: ['u-dana'],
          dueDate: '2026-12-20',
          priority: 'high',
        }),
        task({ id: 'reply', hasNewReply: true, needsAttention: true }),
      ],
      'u-nir',
      new Set(),
    )
    expect(groups.waiting.map((item) => item.id)).toEqual(['wait'])
    const overlapping = groupMatamHome(
      [
        task({
          id: 'both',
          hasNewReply: true,
          waitingOnIds: ['u-dana'],
          status: 'waiting',
        }),
      ],
      'u-nir',
      new Set(),
    )
    expect(overlapping.replies.map((item) => item.id)).toEqual(['both'])
    expect(overlapping.waiting).toHaveLength(0)
    expect(groups.replies.map((item) => item.id)).toEqual(['reply'])
    expect(groups.treatment).toHaveLength(0)
  })

  it('puts a government task in only one home list', () => {
    const groups = groupGovHome(
      [
        task({ id: 'mine', waitingOnIds: ['u-dana'], participantIds: ['u-dana'] }),
        task({ id: 'other', waitingOnIds: ['u-avi'], participantIds: ['u-dana', 'u-avi'] }),
        task({ id: 'involved', participantIds: ['u-dana'] }),
      ],
      'u-dana',
    )
    expect(groups.waitingOnMe.map((item) => item.id)).toEqual(['mine'])
    expect(groups.waitingOnOthers.map((item) => item.id)).toEqual(['other'])
    expect(groups.involved.map((item) => item.id)).toEqual(['involved'])
  })
})
