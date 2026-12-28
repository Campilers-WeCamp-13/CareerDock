import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import AppRouter from '../../../app/router'
import { listApplications } from '../services/applicationService'
import { mockRequest } from '../services/mockServer'

// CDK-111, PRD 4.1. The seed covers every branch of the filter: two LinkedIn
// records, one each on TopCV and ITviec, and one custom platform stored as
// OTHER with a platformOtherName.
vi.mock('../services/applicationService', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, listApplications: vi.fn(actual.listApplications) }
})

beforeEach(() => {
  localStorage.clear()
  listApplications.mockClear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function open() {
  const auth = {
    user: { id: 1, fullName: 'Test User', username: 'testuser', createdAt: '2026-12-13T00:00:00Z' },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }

  render(
    <MemoryRouter initialEntries={['/applications']}>
      <AuthContext.Provider value={auth}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const filter = () => within(screen.getByRole('region', { name: 'Search and filter applications' }))
const change = (label, value) => fireEvent.change(filter().getByLabelText(label), { target: { value } })

async function ready() {
  open()
  await screen.findByText('Acme Vietnam')
}

test('offers the four platforms the API accepts, and nothing else', async () => {
  await ready()
  const select = filter().getByLabelText('Platform')

  expect([...select.options].map(option => option.textContent)).toEqual([
    'All platforms', 'LinkedIn', 'TopCV', 'ITviec', 'Other',
  ])

  // The form's shortcuts are saved as OTHER, so they are not filters of their own.
  expect(within(select).queryByText('VietnamWorks')).not.toBeInTheDocument()
  expect(within(select).queryByText('Company website')).not.toBeInTheDocument()
})

test('filters by platform through the API and updates the record count', async () => {
  await ready()
  change('Platform', 'LINKEDIN')

  expect(await screen.findByText('2 records')).toBeInTheDocument()
  expect(screen.getByText('Nova Tech')).toBeInTheDocument()
  expect(screen.getByText('Bluewave')).toBeInTheDocument()
  expect(screen.queryByText('Acme Vietnam')).not.toBeInTheDocument()

  expect(listApplications).toHaveBeenLastCalledWith(
    { keyword: '', status: '', platform: 'LINKEDIN', appliedFrom: '', appliedTo: '' },
  )
})

test('Other returns every custom platform', async () => {
  await ready()
  change('Platform', 'OTHER')

  // Acme Labs is stored as OTHER with platformOtherName "Company site".
  expect(await screen.findByText('1 record')).toBeInTheDocument()
  expect(screen.getByText('Acme Labs')).toBeInTheDocument()
})

test('combines with the other filters using AND', async () => {
  await ready()
  change('Platform', 'LINKEDIN')
  await screen.findByText('2 records')

  change('Status', 'OFFER')
  expect(await screen.findByText('1 record')).toBeInTheDocument()
  expect(screen.getByText('Bluewave')).toBeInTheDocument()
  expect(screen.queryByText('Nova Tech')).not.toBeInTheDocument()

  change('Search', 'bluewave')
  expect(await screen.findByText('1 record')).toBeInTheDocument()
  expect(screen.getByText('Bluewave')).toBeInTheDocument()
})

test('a platform on its own is an active filter, and Reset clears it', async () => {
  await ready()
  expect(filter().queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()

  change('Platform', 'ITVIEC')
  expect(await screen.findByText('1 record')).toBeInTheDocument()

  fireEvent.click(filter().getByRole('button', { name: 'Reset filters' }))
  expect(await screen.findByText('5 records')).toBeInTheDocument()
  expect(filter().getByLabelText('Platform')).toHaveValue('')
})

test('an empty result offers a way back instead of a bare blank', async () => {
  await ready()
  change('Platform', 'TOPCV')
  await screen.findByText('1 record')

  change('Status', 'OFFER')
  const empty = (await screen.findByText('No applications found')).closest('.state')
  expect(within(empty).getByRole('button', { name: 'Reset filters' })).toBeInTheDocument()

  fireEvent.click(within(empty).getByRole('button', { name: 'Reset filters' }))
  expect(await screen.findByText('5 records')).toBeInTheDocument()
})

test('the mock server refuses a platform the API does not know', async () => {
  await expect(mockRequest('GET', '/applications?platform=VIETNAMWORKS')).rejects.toMatchObject({
    status: 400,
    code: 'VALIDATION_ERROR',
    fields: { platform: 'Select a valid platform.' },
  })
})

test('the Kanban board keeps no platform filter', async () => {
  const auth = {
    user: { id: 1, fullName: 'Test User', username: 'testuser', createdAt: '2026-12-13T00:00:00Z' },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }

  render(
    <MemoryRouter initialEntries={['/board']}>
      <AuthContext.Provider value={auth}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

  await screen.findByText('Acme Vietnam')
  expect(screen.queryByLabelText('Platform')).not.toBeInTheDocument()
})
