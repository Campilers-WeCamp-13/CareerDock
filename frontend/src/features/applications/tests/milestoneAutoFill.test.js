import { beforeEach, describe, expect, it } from 'vitest'
import { mockRequest } from '../services/mockServer'

const today = new Date().toISOString().slice(0, 10)

const draft = {
  companyName: 'Nova Tech',
  jobTitle: 'Backend Intern',
  platform: 'LINKEDIN',
  appliedDate: '2026-12-01',
  status: 'APPLIED',
  inProgressDate: null,
  interviewDate: null,
  offerDate: null,
}

const create = (overrides = {}) => mockRequest('POST', '/applications', { ...draft, ...overrides })
const patch = (id, body) => mockRequest('PATCH', `/applications/${id}`, body)

beforeEach(() => localStorage.clear())

describe('status timeline auto-fill in the mock', () => {
  it('fills the stage date when the status moves to it', async () => {
    const created = await create()
    expect(created.inProgressDate).toBe(null)

    const moved = await patch(created.id, { status: 'IN_PROGRESS' })
    expect(moved.inProgressDate).toBe(today)
  })

  it('does not touch the other stages', async () => {
    const created = await create()
    const moved = await patch(created.id, { status: 'INTERVIEW' })
    expect(moved.interviewDate).toBe(today)
    expect(moved.inProgressDate).toBe(null)
    expect(moved.offerDate).toBe(null)
  })

  it('replaces an older date when the status moves to that stage', async () => {
    const created = await create({ status: 'APPLIED', inProgressDate: '2026-12-05' })
    const moved = await patch(created.id, { status: 'IN_PROGRESS' })
    expect(moved.inProgressDate).toBe(today)
  })

  it('records when the status changed, not other edits', async () => {
    const created = await create()
    expect(created.statusUpdatedAt).toBe(null)

    const moved = await patch(created.id, { status: 'INTERVIEW' })
    expect(moved.statusUpdatedAt).toEqual(expect.any(String))

    const edited = await patch(created.id, { notes: 'hello' })
    expect(edited.statusUpdatedAt).toBe(moved.statusUpdatedAt)
  })

  it('prefers a date sent in the same request', async () => {
    const created = await create()
    const moved = await patch(created.id, { status: 'OFFER', offerDate: '2026-12-18' })
    expect(moved.offerDate).toBe('2026-12-18')
  })

  it('still lets the user clear a date without the status refilling it', async () => {
    const created = await create()
    const moved = await patch(created.id, { status: 'IN_PROGRESS' })
    expect(moved.inProgressDate).toBe(today)

    const cleared = await patch(created.id, { inProgressDate: null })
    expect(cleared.inProgressDate).toBe(null)
    expect(cleared.status).toBe('IN_PROGRESS')
  })

  it.each(['APPLIED', 'REJECTED'])('fills nothing for status %s', async status => {
    const created = await create()
    const moved = await patch(created.id, { status })
    expect([moved.inProgressDate, moved.interviewDate, moved.offerDate])
      .toEqual([null, null, null])
  })

  it('fills the stage date when an application is created at that stage', async () => {
    const created = await create({ status: 'INTERVIEW' })
    expect(created.interviewDate).toBe(today)
  })
})
