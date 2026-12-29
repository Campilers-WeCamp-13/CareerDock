import { beforeEach, afterEach, test, expect, vi } from 'vitest'
import { AuthContext } from '../../auth/context/AuthContext'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { listApplications } from '../services/applicationService'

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

function open(path = '/applications') {
  const auth = {
    user: {
      id: 1,
      fullName: 'Test User',
      username: 'testuser',
      createdAt: '2026-12-13T00:00:00Z',
    },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }

  render(
    <MemoryRouter initialEntries={[path]}>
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

test('shows initial loading and all records', async () => {
  open()
  expect(screen.getByText('Loading...')).toBeInTheDocument()
  expect(await screen.findByText('5 records')).toBeInTheDocument()
})

test('searches by company and updates the record count', async () => {
  await ready()
  change('Search', 'aCmE')
  expect(screen.getByText('Searching applications...')).toBeInTheDocument()
  expect(await screen.findByText('2 records')).toBeInTheDocument()
  expect(screen.getByText('Acme Labs')).toBeInTheDocument()
  expect(screen.queryByText('Nova Tech')).not.toBeInTheDocument()
})

test('searches by job title', async () => {
  await ready()
  change('Search', 'Backend')
  expect(await screen.findByText('Nova Tech')).toBeInTheDocument()
  expect(screen.queryByText('Acme Vietnam')).not.toBeInTheDocument()
})

test('filters by status', async () => {
  await ready()
  change('Status', 'OFFER')
  expect(await screen.findByText('Bluewave')).toBeInTheDocument()
  expect(screen.getByText('1 record')).toBeInTheDocument()
})

test('combines keyword, status and date filters', async () => {
  await ready()
  change('Search', 'Acme')
  change('Status', 'APPLIED')
  change('Applied from', '2026-12-09')
  change('Applied to', '2026-12-09')
  expect(await screen.findByText('1 record')).toBeInTheDocument()
  expect(screen.getByText('Acme Vietnam')).toBeInTheDocument()
  expect(screen.queryByText('Acme Labs')).not.toBeInTheDocument()
})

test('filters dates through the API', async () => {
  await ready()
  listApplications.mockClear()
  change('Applied from', '2026-12-05')
  expect(await screen.findByText('2 records')).toBeInTheDocument()
  expect(screen.queryByText('Orion Software')).not.toBeInTheDocument()
  expect(listApplications).toHaveBeenCalledExactlyOnceWith({ keyword: '', status: '', platform: '', appliedFrom: '2026-12-05', appliedTo: '' })
})

test('rejects an inverted date range', async () => {
  await ready()
  change('Applied from', '2026-12-10')
  change('Applied to', '2026-12-01')
  expect(screen.getByText('Applied From must be on or before Applied To.')).toBeInTheDocument()
  expect(screen.getByText('Please correct the filters to continue.')).toBeInTheDocument()
})

test('shows empty search results and resets filters', async () => {
  await ready()
  change('Search', 'UnknownCompany')
  expect(await screen.findByText('No applications found')).toBeInTheDocument()
  fireEvent.click(filter().getByRole('button', { name: 'Reset filters' }))
  expect(screen.getByText('5 records')).toBeInTheDocument()
  expect(filter().getByLabelText('Search')).toHaveValue('')
})

test('debounces search for 300 milliseconds', async () => {
  await ready()
  vi.useFakeTimers()
  listApplications.mockClear()
  listApplications.mockResolvedValueOnce([])
  change('Search', 'A')
  await act(async () => { await vi.advanceTimersByTimeAsync(200) })
  change('Search', 'Acme')
  await act(async () => { await vi.advanceTimersByTimeAsync(299) })
  expect(listApplications).not.toHaveBeenCalled()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(listApplications).toHaveBeenCalledExactlyOnceWith({ keyword: 'Acme', status: '', platform: '', appliedFrom: '', appliedTo: '' })
})

test('shows search failure and retries successfully', async () => {
  await ready()
  listApplications.mockRejectedValueOnce(new Error('Network error'))
  change('Search', 'Acme')
  expect(await screen.findByText('We could not search your applications')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('2 records')).toBeInTheDocument()
})

test('resets pagination when filters change', async () => {
  const records = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1, companyName: `Company ${i + 1}`, jobTitle: 'Developer',
    appliedDate: '2026-12-01', createdAt: '2026-12-01T09:00:00Z',
    platform: 'TOPCV', status: 'APPLIED', location: '',
  }))
  localStorage.setItem('careerdock.mock.applications', JSON.stringify(records))
  open()
  await screen.findByText('6 records')
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('Company 6')).toBeInTheDocument()
  change('Applied from', '2026-12-01')
  await screen.findByText('6 records')
  expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('Company 1')).toBeInTheDocument()
})

test('resets pagination to page 1 after creating an application on page 2', async () => {
  const records = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1, companyName: `Company ${i + 1}`, jobTitle: 'Developer',
    appliedDate: '2026-12-01', createdAt: `2026-12-01T0${9 - i}:00:00Z`,
    platform: 'TOPCV', status: 'APPLIED', location: '',
  }))
  localStorage.setItem('careerdock.mock.applications', JSON.stringify(records))
  open()
  await screen.findByText('6 records')
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('Company 6')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Add application' }))
  const dialog = screen.getByRole('dialog', { name: 'Add application' })
  fireEvent.change(within(dialog).getByLabelText(/Company name/i), { target: { value: 'Newest Corp' } })
  fireEvent.change(within(dialog).getByLabelText(/Job title/i), { target: { value: 'Frontend Engineer' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save application' }))

  expect(await screen.findByText('7 records')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('Newest Corp')).toBeInTheDocument()
})

test('stays on page 2 after editing an application on page 2', async () => {
  const records = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1, companyName: `Company ${i + 1}`, jobTitle: 'Developer',
    appliedDate: '2026-12-01', createdAt: `2026-12-01T0${9 - i}:00:00Z`,
    platform: 'TOPCV', status: 'APPLIED', location: '',
  }))
  localStorage.setItem('careerdock.mock.applications', JSON.stringify(records))
  open()
  await screen.findByText('6 records')
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')

  fireEvent.click(screen.getByRole('button', { name: /Edit Company 6/i }))
  const dialog = screen.getByRole('dialog', { name: 'Edit application' })
  fireEvent.change(within(dialog).getByLabelText(/Job title/i), { target: { value: 'Senior Developer' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByText('Senior Developer')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
})

test('keeps search controls out of the Kanban board', async () => {
  open('/board')
  expect(await screen.findByText('Acme Vietnam')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Search and filter applications' })).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Application pagination' })).not.toBeInTheDocument()
})
