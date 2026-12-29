import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import AppRouter from '../../../app/router'
import { listApplications } from '../services/applicationService'

// AC-INS-13: the Insights page links here with the cohort a bar stood for, so
// the list has to arrive already filtered. Without this the link opened the
// full list and the reader had to re-apply the filter by hand.
vi.mock('../services/applicationService', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, listApplications: vi.fn(actual.listApplications) }
})

beforeEach(() => {
  localStorage.clear()
  listApplications.mockClear()
})

afterEach(cleanup)

function open(entry) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthContext.Provider value={{
        user: { id: 1, fullName: 'Test User', username: 'testuser', createdAt: '2026-12-13T00:00:00Z' },
        isAuthenticated: true,
        isLoading: false,
        login: vi.fn(),
        logout: vi.fn(),
      }}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const filter = () => within(screen.getByRole('region', { name: 'Search and filter applications' }))

test('arrives filtered to the status the bar counted', async () => {
  open('/applications?status=APPLIED')

  expect(await screen.findByRole('combobox', { name: 'Status' })).toHaveValue('APPLIED')
  await waitFor(() => expect(listApplications)
    .toHaveBeenCalledWith(expect.objectContaining({ status: 'APPLIED' })))
})

test('arrives filtered to the platform, by the code the API takes', async () => {
  open('/applications?platform=LINKEDIN')

  expect(await screen.findByRole('combobox', { name: 'Platform' })).toHaveValue('LINKEDIN')
  expect(await screen.findByText('2 records')).toBeInTheDocument()
})

// A job title is not a filter of its own, so the breakdown hands it over as a
// keyword and the search box shows what is being searched for.
test('arrives searching for the job title the bar counted', async () => {
  open('/applications?keyword=Backend%20Engineer')

  expect(await screen.findByRole('searchbox', { name: 'Search' })).toHaveValue('Backend Engineer')
  await waitFor(() => expect(listApplications)
    .toHaveBeenCalledWith(expect.objectContaining({ keyword: 'Backend Engineer' })))
})

test('opens the full list when the URL names nothing', async () => {
  open('/applications')

  await screen.findByText('Acme Vietnam')
  expect(filter().getByRole('combobox', { name: 'Status' })).toHaveValue('')
  expect(filter().getByRole('combobox', { name: 'Platform' })).toHaveValue('')
})

// A stale or hand-typed URL must not set a filter the API would reject: the
// page opens unfiltered instead of showing an error the reader did not cause.
test('ignores a value the contract does not define', async () => {
  open('/applications?status=PENDING&platform=MONSTER')

  await screen.findByText('Acme Vietnam')
  expect(filter().getByRole('combobox', { name: 'Status' })).toHaveValue('')
  expect(filter().getByRole('combobox', { name: 'Platform' })).toHaveValue('')
})

test('lets the reader clear a filter the URL set', async () => {
  open('/applications?status=APPLIED')
  await screen.findByRole('button', { name: 'Reset filters' })

  const reset = screen.getAllByRole('button', { name: 'Reset filters' })[0]
  reset.click()

  await waitFor(() => expect(filter().getByRole('combobox', { name: 'Status' })).toHaveValue(''))
})
