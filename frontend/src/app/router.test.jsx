import { beforeEach, afterEach, test, expect, vi } from 'vitest'
import { AuthContext } from '../features/auth/context/AuthContext'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from './router'
import { todayISO } from '../shared/utils/dateHelpers'

const KEY = 'careerdock.mock.applications'
const stored = () => JSON.parse(localStorage.getItem(KEY))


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

  return userEvent.setup()
}


beforeEach(() => localStorage.clear())
afterEach(cleanup)

test('APP-C-01/06: creates an application with default status and date', async () => {
  const user = open()
  await screen.findByText('Acme Vietnam')
  await user.click(screen.getByRole('button', { name: 'Add application' }))
  expect(screen.getByLabelText('Company name *')).toHaveFocus()
  expect(screen.getByLabelText('Applied date *')).toHaveValue(todayISO())
  await user.type(screen.getByLabelText('Company name *'), 'Orbit')
  await user.type(screen.getByLabelText('Job title *'), 'QA')
  await user.click(screen.getByRole('button', { name: 'Save application' }))
  expect(await screen.findByText('Application created.')).toBeInTheDocument()
  expect(await screen.findByText('Orbit')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(stored().at(-1)).toMatchObject({ companyName: 'Orbit', status: 'APPLIED' })
})

test('APP-C-02..05: shows every error at once and saves nothing', async () => {
  const user = open()
  await screen.findByText('Acme Vietnam')
  await user.click(screen.getByRole('button', { name: 'Add application' }))
  await user.selectOptions(screen.getByLabelText('Platform *'), 'OTHER')
  await user.type(screen.getByLabelText('Job URL'), 'htp:/bad-url')
  await user.type(screen.getByLabelText('Salary'), '100')
  await user.click(screen.getByRole('button', { name: 'Save application' }))
  for (const message of [
    'Company name is required (1–150 characters).',
    'Job title is required (1–150 characters).',
    'Enter an other platform name (1–80 characters).',
    'Enter a valid http:// or https:// URL (max 2048 characters).',
    'Select a currency when salary is provided.',
  ])
    expect(screen.getByText(message)).toBeInTheDocument()
  expect(screen.getByLabelText('Company name *')).toHaveFocus()
  expect(stored()).toBeNull()
})

test('APP-U-01: edit is prefilled and keeps untouched fields', async () => {
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Edit Acme Vietnam' }))
  expect(screen.getByLabelText('Salary')).toHaveValue('25000000')
  const title = screen.getByLabelText('Job title *')
  await user.clear(title)
  await user.type(title, 'Senior BA')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Application updated.')).toBeInTheDocument()
  expect(stored()[0]).toMatchObject({
    jobTitle: 'Senior BA',
    salary: 25000000,
    notes: 'Recruiter contacted me through the careers page.',
    createdAt: '2026-12-09T09:00:00+07:00',
  })
})

test('APP-U-02: changing status leaves other fields alone', async () => {
  const user = open()
  await user.selectOptions(await screen.findByLabelText('Status of Acme Vietnam — Junior Business Analyst'), 'OFFER')
  expect(await screen.findByText('Application status updated.')).toBeInTheDocument()
  expect(stored()[0]).toMatchObject({ status: 'OFFER', jobTitle: 'Junior Business Analyst', salary: 25000000 })
})

test('APP-D-01..03: cancel keeps the record, confirm removes it', async () => {
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Delete Nova Tech' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('Nova Tech — Backend Intern')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Nova Tech')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Delete Nova Tech' }))
  await user.click(screen.getByRole('button', { name: 'Delete application' }))
  expect(await screen.findByText('Application deleted.')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByText('Nova Tech')).not.toBeInTheDocument())
})

test('deleting from the detail page returns to the list', async () => {
  const user = open('/applications/2')
  await user.click(await screen.findByRole('button', { name: 'Delete' }))
  await user.click(screen.getByRole('button', { name: 'Delete application' }))
  expect(await screen.findByRole('heading', { name: 'Application tracker' })).toBeInTheDocument()
  expect(stored()).toHaveLength(4)
})

test('dragging a card on the board changes its status', async () => {
  open('/board')
  const card = (await screen.findByText('Acme Vietnam')).closest('article')
  const data = {}
  const dataTransfer = {
    setData: (type, value) => (data[type] = value),
    getData: (type) => data[type],
  }
  const column = screen.getByRole('region', { name: 'Offer' })
  fireEvent.dragStart(card, { dataTransfer })
  fireEvent.drop(column, { dataTransfer })
  expect(within(column).getByText('Acme Vietnam')).toBeInTheDocument()
  expect(await screen.findByText('Application status updated.')).toBeInTheDocument()
  expect(stored()[0]).toMatchObject({ companyName: 'Acme Vietnam', status: 'OFFER' })
})

test('choosing Other asks for the platform name and saves it', async () => {
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Edit Nova Tech' }))
  await user.selectOptions(screen.getByLabelText('Platform *'), 'OTHER')
  expect(screen.getByLabelText('Other platform name *')).toHaveFocus()
  await user.keyboard('JobStreet')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('JobStreet')).toBeInTheDocument()
  expect(stored()[1]).toMatchObject({ platform: 'OTHER', platformOtherName: 'JobStreet' })
})

test('a common platform is saved as OTHER and stays selected when editing', async () => {
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Edit Nova Tech' }))
  await user.selectOptions(screen.getByLabelText('Platform *'), 'VIETNAMWORKS')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Application updated.')).toBeInTheDocument()
  expect(await screen.findByText('VietnamWorks')).toBeInTheDocument()
  expect(stored()[1]).toMatchObject({ platform: 'OTHER', platformOtherName: 'VietnamWorks' })
  await user.click(screen.getByRole('button', { name: 'Edit Nova Tech' }))
  expect(screen.getByLabelText('Platform *')).toHaveValue('VIETNAMWORKS')
})

test('theme switch changes the page and remembers the choice', async () => {
  const initialTheme = document.documentElement.dataset.theme
  document.documentElement.dataset.theme = 'light'
  try {
    const user = open()
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('careerdock.theme')).toBe('dark')
    await user.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  } finally {
    if (initialTheme === undefined) delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = initialTheme
  }
})

test('APP-R-02: empty state', async () => {
  localStorage.setItem(KEY, '[]')
  open()
  expect(await screen.findByText('No applications yet')).toBeInTheDocument()
})

test('APP-R-04: unknown id', async () => {
  open('/applications/999')
  expect(await screen.findByText('Application not found')).toBeInTheDocument()
})
