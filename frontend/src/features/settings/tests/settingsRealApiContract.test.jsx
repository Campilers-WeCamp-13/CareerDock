// Real-mode FE integration: only HTTP transport is simulated.
// This suite does not claim that the real backend or database is available.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import AuthProvider from '../../auth/context/AuthProvider'
import { clearSession, getAccessToken, saveSession, setLogoutPending } from '../../auth/utils/authSession'
import { mockAuthRequest } from '../../auth/services/mockAuthServer'

vi.hoisted(() => {
  vi.stubEnv('VITE_USE_MOCK', 'false')
})
vi.mock('../../auth/services/mockAuthServer', () => ({
  mockAuthRequest: vi.fn(() => { throw new Error('Mock mode must not be used') }),
}))

const USER = { id: 42, fullName: 'Original Name', email: 'contract@example.com', createdAt: '2026-12-18T01:00:00.000Z' }
const TOKEN = 'test-access-token'
const NEXT_TOKEN = 'test-refreshed-token'
const PAIR = { currentPassword: 'OldPass1!', newPassword: 'ExampleNew1!', confirmPassword: 'ExampleNew1!' }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let http

function serve(patch, refresh = () => json({ code: 'INVALID_TOKEN' }, 401)) {
  http.mockImplementation(async (url, options) => {
    if (url === '/api/auth/me' && options.method === 'GET') return json(USER)
    if (url === '/api/settings/notifications' && options.method === 'GET') return json({ inactivityThresholdDays: 14, interviewEmailEnabled: true })
    if (url === '/api/auth/me' && options.method === 'PATCH') return patch(options)
    if (url === '/api/auth/refresh' && options.method === 'POST') return refresh(options)
    throw new Error('Unexpected HTTP request')
  })
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  setLogoutPending(false)
  saveSession({ accessToken: TOKEN, tokenType: 'Bearer', expiresIn: 900 })
  http = vi.fn()
  vi.stubGlobal('fetch', http)
  mockAuthRequest.mockClear()
})
afterEach(() => {
  cleanup()
  clearSession()
  setLogoutPending(false)
  sessionStorage.clear()
  vi.unstubAllGlobals()
  expect(mockAuthRequest).not.toHaveBeenCalled()
})

const account = () => screen.getByRole('region', { name: 'Account' })
const patchCalls = () => http.mock.calls.filter(([url, options]) => url === '/api/auth/me' && options.method === 'PATCH')
async function open() {
  render(<MemoryRouter initialEntries={['/settings']}><AuthProvider><AppRouter /></AuthProvider></MemoryRouter>)
  const actor = userEvent.setup()
  await actor.click(await screen.findByRole('button', { name: 'Edit profile' }))
  return actor
}
async function name(actor, value) {
  const input = within(account()).getByLabelText(/Full name/)
  await actor.clear(input)
  await actor.type(input, value)
}
async function password(actor) {
  await actor.type(screen.getByLabelText('Current password'), PAIR.currentPassword)
  await actor.type(screen.getByLabelText('New password'), PAIR.newPassword)
  await actor.type(screen.getByLabelText('Confirm new password'), PAIR.confirmPassword)
}
async function save(actor) {
  await actor.click(within(account()).getByRole('button', { name: 'Save changes' }))
}
function expectPatch(payload, token = TOKEN) {
  expect(patchCalls()).toEqual([['/api/auth/me', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload), credentials: 'include',
  }]])
}

describe('CDK-92 real API contract integration (simulated HTTP)', () => {
  it('name-only: sends authenticated PATCH and synchronizes sidebar from User response', async () => {
    serve(() => json({ ...USER, fullName: 'Server Name' }))
    const actor = await open()
    await name(actor, ' Server Name ')
    await save(actor)
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    expectPatch({ fullName: 'Server Name' })
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText('Server Name')).toBeInTheDocument()
  })

  it('password-only: does not send name or store the new password', async () => {
    serve(() => json(USER))
    const actor = await open()
    await password(actor)
    await save(actor)
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    expectPatch(PAIR)
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(PAIR.newPassword)
    expect(getAccessToken()).toBe(TOKEN)
  })

  it('combined: one PATCH with both changed fields', async () => {
    serve(() => json({ ...USER, fullName: 'Combined Name' }))
    const actor = await open()
    await name(actor, 'Combined Name')
    await password(actor)
    await save(actor)
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    // Payload field ordering is not part of the wire contract.
    expect(patchCalls()).toHaveLength(1)
    expect(JSON.parse(patchCalls()[0][1].body)).toEqual({ fullName: 'Combined Name', ...PAIR })
  })

  it('maps 400 field errors and does not report success', async () => {
    serve(() => json({ code: 'VALIDATION_ERROR', errors: [{ field: 'newPassword', message: 'Backend rejected password.' }] }, 400))
    const actor = await open()
    await password(actor)
    await save(actor)
    expect(await screen.findByText('Backend rejected password.')).toBeInTheDocument()
    expect(screen.getByLabelText('New password')).toHaveValue('')
    expect(screen.queryByText('Account information updated.')).not.toBeInTheDocument()
    expectPatch(PAIR)
  })

  it('maps backend NO_CHANGES as a form error', async () => {
    serve(() => json({ code: 'NO_CHANGES' }, 400))
    const actor = await open()
    await name(actor, 'Changed Name')
    await save(actor)
    expect(await screen.findByRole('alert')).toHaveTextContent('No changes to save.')
    expectPatch({ fullName: 'Changed Name' })
  })

  it('handles missing endpoint without mock fallback or fake success', async () => {
    serve(() => json({ code: 'NOT_FOUND' }, 404))
    const actor = await open()
    await name(actor, 'Changed Name')
    await save(actor)
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByLabelText(/Full name/)).toHaveValue('Changed Name')
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText(USER.fullName)).toBeInTheDocument()
    expect(screen.queryByText('Account information updated.')).not.toBeInTheDocument()
    expectPatch({ fullName: 'Changed Name' })
  })

  it('refreshes a 401 once and retries the same payload with the new token', async () => {
    serve(options => options.headers.Authorization === `Bearer ${TOKEN}`
      ? json({ code: 'TOKEN_EXPIRED' }, 401)
      : json({ ...USER, fullName: 'Refreshed Name' }),
    () => json({ accessToken: NEXT_TOKEN, tokenType: 'Bearer', expiresIn: 900 }))
    const actor = await open()
    await name(actor, 'Refreshed Name')
    await save(actor)
    expect(await screen.findByText('Account information updated.')).toBeInTheDocument()
    expect(http.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    expect(patchCalls()).toHaveLength(2)
    expect(patchCalls().map(([, options]) => options.headers.Authorization)).toEqual([`Bearer ${TOKEN}`, `Bearer ${NEXT_TOKEN}`])
    expect(patchCalls().map(([, options]) => JSON.parse(options.body))).toEqual([{ fullName: 'Refreshed Name' }, { fullName: 'Refreshed Name' }])
  })

  it('redirects to login if the refresh token is rejected', async () => {
    serve(() => json({ code: 'TOKEN_EXPIRED' }, 401))
    const actor = await open()
    await name(actor, 'Changed Name')
    await save(actor)
    expect(await screen.findByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
    expect(patchCalls()).toHaveLength(1)
    expect(screen.queryByText('Account information updated.')).not.toBeInTheDocument()
  })

  it('rejects a mismatched user response instead of updating a different user', async () => {
    serve(() => json({ ...USER, id: 99, fullName: 'Wrong User' }))
    const actor = await open()
    await name(actor, 'Changed Name')
    await save(actor)
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(within(screen.getByRole('group', { name: 'Account' })).getByText(USER.fullName)).toBeInTheDocument()
    expect(screen.queryByText('Wrong User')).not.toBeInTheDocument()
  })
})

it('maps incorrect current password and clears all three credentials', async () => {
  serve(() => json({ code: 'VALIDATION_ERROR', errors: [{ field: 'currentPassword', message: 'Current password is incorrect' }] }, 400))
  const actor = await open()
  await password(actor)
  await save(actor)
  expect(await screen.findByText('Current password is incorrect.')).toBeInTheDocument()
  for (const label of ['Current password', 'New password', 'Confirm new password']) {
    expect(screen.getByLabelText(label)).toHaveValue('')
  }
  expect(screen.queryByText('Account information updated.')).not.toBeInTheDocument()
  expectPatch(PAIR)
})
