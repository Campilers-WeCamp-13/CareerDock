import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AppRouter from '../../../app/router'
import { AuthContext } from '../../auth/context/AuthContext'
import { listApplications } from '../../applications/services/applicationService'
import { getInterviewScope, listInterviews, saveInterview } from '../services/interviewService'

const USER = { id: 1, username: 'testuser', fullName: 'Test User' }
const SCOPE = getInterviewScope(USER)
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30',
  timeFormat: '24h', durationMinutes: 60, color: 'purple',
  meetingLink: 'https://meet.google.com/example', skills: [],
  notes: '', lessons: '', status: 'SCHEDULED', reminderMinutes: 0,
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-12-16T10:00:00+07:00'))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  vi.restoreAllMocks()
})

function renderApp(id) {
  render(
    <MemoryRouter initialEntries={[`/applications/${id}`]}>
      <AuthContext.Provider value={{
        user: USER, isAuthenticated: true, isLoading: false,
        isLoggingOut: false, logoutError: '', logout: vi.fn(),
      }}>
        <AppRouter />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const change = (element, value) => fireEvent.change(element, { target: { value } })

describe('Linked interviews on the real Application Detail route', () => {
  it('renders the matching interviews without removing Application overview or Notes', async () => {
    await saveInterview(SCOPE, DRAFT)
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'Other interview', interviewTime: '16:00' })
    renderApp(1)

    expect(await screen.findByRole('heading', { name: 'Acme Vietnam' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Application overview' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument()

    const section = within(await screen.findByRole('region', { name: 'Interviews' }))
    expect(await section.findByText('1 interview linked to this application.')).toBeInTheDocument()
    expect(section.getByText(DRAFT.round)).toBeInTheDocument()
    expect(section.queryByText('Other interview')).not.toBeInTheDocument()

    fireEvent.click(section.getByRole('link', { name: 'View details for Technical interview' }))
    expect(await screen.findByRole('heading', { name: DRAFT.round })).toBeInTheDocument()
  })

  it('prefills the application when adding an interview, updates the linked list and preserves application data', async () => {
    const applicationsBefore = await listApplications()
    renderApp(2)
    expect(await screen.findByRole('heading', { name: 'Nova Tech' })).toBeInTheDocument()
    const section = within(await screen.findByRole('region', { name: 'Interviews' }))
    expect(await section.findByText('No interviews added.')).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toEqual([])

    fireEvent.click(section.getByRole('button', { name: 'Add interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Add interview' }))
    expect(form.getByRole('combobox', { name: /^Application/ })).toHaveValue('2')
    change(form.getByRole('textbox', { name: /^Interview round/ }), 'HR round')
    change(form.getByRole('combobox', { name: /^Interview type/ }), DRAFT.type)
    change(form.getByLabelText(/^Interview date/), DRAFT.interviewDate)
    change(form.getByRole('textbox', { name: /^Interview time/ }), DRAFT.interviewTime)
    change(form.getByRole('combobox', { name: /^Duration/ }), '60')
    change(form.getByRole('textbox', { name: /^Meeting Link/ }), DRAFT.meetingLink)
    fireEvent.click(form.getByRole('button', { name: 'Save interview' }))

    expect(await section.findByText('1 interview linked to this application.')).toBeInTheDocument()
    expect(section.getByText('HR round')).toBeInTheDocument()
    expect(screen.getByText('Interview created.')).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toMatchObject([{ applicationId: 2, round: 'HR round' }])
    expect(await listApplications()).toEqual(applicationsBefore)
  })
})
