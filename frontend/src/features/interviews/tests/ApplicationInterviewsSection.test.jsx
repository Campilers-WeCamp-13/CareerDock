import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Link, MemoryRouter, Outlet, Route, Routes, useParams } from 'react-router-dom'
import { AuthContext } from '../../auth/context/AuthContext'
import { listApplications } from '../../applications/services/applicationService'
import ApplicationInterviewsSection from '../components/ApplicationInterviewsSection'
import InterviewDetailPage from '../pages/InterviewDetailPage'
import { getInterviewScope, listInterviews, saveInterview } from '../services/interviewService'

vi.mock('../../applications/services/applicationService', async importOriginal => ({
  ...await importOriginal(),
  listApplications: vi.fn(),
}))

const USER = { id: 1, username: 'tester' }
const SCOPE = getInterviewScope(USER)
const APPLICATIONS = [
  { id: 1, companyName: 'Nova', jobTitle: 'Developer', status: 'INTERVIEW' },
  { id: 2, companyName: 'Acme', jobTitle: 'QA', status: 'APPLIED' },
]
const DRAFT = {
  applicationId: 1, round: 'Technical interview', type: 'ONLINE',
  interviewDate: '2099-12-17', interviewTime: '14:30',
  timeFormat: '24h', durationMinutes: 60, color: 'purple',
  meetingLink: 'https://meet.google.com/example', skills: [],
  notes: '', lessons: '', status: 'SCHEDULED',
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-12-16T10:00:00+07:00'))
  listApplications.mockReset()
  listApplications.mockResolvedValue(APPLICATIONS)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

function ApplicationHarness() {
  const { id } = useParams()
  return (
    <>
      <Link to="/applications/2">Other application</Link>
      <ApplicationInterviewsSection applicationId={id} />
    </>
  )
}

function renderSection(path = '/applications/1') {
  const showToast = vi.fn()
  const result = render(
    <AuthContext.Provider value={{ user: USER }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Outlet context={{ showToast }} />}>
            <Route path="/applications/:id" element={<ApplicationHarness />} />
            <Route path="/interviews/:id" element={<InterviewDetailPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { ...result, showToast }
}

const section = () => within(screen.getByRole('region', { name: 'Interviews' }))
const change = (element, value) => fireEvent.change(element, { target: { value } })

function fillForm(form, overrides = {}) {
  change(form.getByRole('textbox', { name: /^Interview round/ }), overrides.round ?? DRAFT.round)
  change(form.getByRole('combobox', { name: /^Interview type/ }), 'ONLINE')
  change(form.getByLabelText(/^Interview date/), DRAFT.interviewDate)
  change(form.getByRole('textbox', { name: /^Interview time/ }), overrides.time ?? DRAFT.interviewTime)
  change(form.getByRole('combobox', { name: /^Duration/ }), '60')
  change(form.getByRole('textbox', { name: /^Meeting Link/ }), DRAFT.meetingLink)
  fireEvent.click(form.getByRole('button', { name: 'Save interview' }))
}

describe('CDK-75/CDK-84 linked interviews integration component', () => {
  it('displays only interviews associated with the application, including completed and cancelled', async () => {
    await saveInterview(SCOPE, { ...DRAFT, round: 'Technical', status: 'COMPLETED' })
    await saveInterview(SCOPE, { ...DRAFT, round: 'HR round', status: 'CANCELLED', interviewTime: '09:00' })
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'Other application interview', interviewTime: '16:00' })
    renderSection()
    expect(await section().findByText('2 interviews linked to this application.')).toBeInTheDocument()
    expect(section().getAllByRole('listitem')[0]).toHaveTextContent('HR round')
    expect(section().getAllByRole('listitem')[1]).toHaveTextContent('17 Dec 2099 · 14:30')
    expect(section().queryByText('Other application interview')).not.toBeInTheDocument()
    fireEvent.click(section().getByRole('link', { name: 'View details for Technical' }))
    expect(await screen.findByRole('heading', { name: 'Technical' })).toBeInTheDocument()
    expect(screen.getByText('Completed')).toBeInTheDocument()
  })
  it('shows required empty state for Interview-stage application without creating records automatically', async () => {
    renderSection()
    expect(await section().findByText('No interviews added.')).toBeInTheDocument()
    expect(section().getByText('0 interviews linked to this application.')).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toEqual([])
  })
  it('opens Add with current application preselected and refreshes linked records after save', async () => {
    const { showToast } = renderSection()
    await section().findByText('No interviews added.')
    fireEvent.click(section().getByRole('button', { name: 'Add interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Add interview' }))
    expect(form.getByRole('combobox', { name: /^Application/ })).toHaveValue('1')
    fillForm(form)
    expect(await section().findByText('1 interview linked to this application.')).toBeInTheDocument()
    expect(section().getByText(DRAFT.round)).toBeInTheDocument()
    expect(showToast).toHaveBeenCalledWith('Interview created.')
    expect(await listInterviews(SCOPE)).toMatchObject([{ applicationId: 1 }])
  })
  it('validates overlap against all interviews, including a different application not shown in this section', async () => {
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'Other round' })
    renderSection()
    await section().findByText('No interviews added.')
    fireEvent.click(section().getByRole('button', { name: 'Add interview' }))
    const form = within(screen.getByRole('dialog', { name: 'Add interview' }))
    fillForm(form)
    expect(form.getByText(/overlaps with/)).toBeInTheDocument()
    expect(await listInterviews(SCOPE)).toHaveLength(1)
  })
  it('reloads the correct linked list when application changes and resets the draft', async () => {
    await saveInterview(SCOPE, DRAFT)
    await saveInterview(SCOPE, { ...DRAFT, applicationId: 2, round: 'QA round', interviewTime: '16:00' })
    renderSection()
    await section().findByText(DRAFT.round)
    fireEvent.click(screen.getByRole('link', { name: 'Other application' }))
    expect(await section().findByText('QA round')).toBeInTheDocument()
    expect(section().queryByText(DRAFT.round)).not.toBeInTheDocument()
    fireEvent.click(section().getByRole('button', { name: 'Add interview' }))
    expect(within(screen.getByRole('dialog')).getByRole('combobox', { name: /^Application/ })).toHaveValue('2')
  })
  it('handles failure with a retry without displaying a misleading empty state', async () => {
    listApplications.mockRejectedValueOnce(new Error('Network error'))
    renderSection()
    expect(await section().findByRole('alert')).toHaveTextContent('We could not load linked interviews.')
    expect(section().getByRole('button', { name: 'Add interview' })).toBeDisabled()
    expect(section().queryByText('No interviews added.')).not.toBeInTheDocument()
    fireEvent.click(section().getByRole('button', { name: 'Try again' }))
    expect(await section().findByText('No interviews added.')).toBeInTheDocument()
    expect(section().getByRole('button', { name: 'Add interview' })).toBeEnabled()
  })
  it('disables Add if the application no longer exists', async () => {
    renderSection('/applications/999')
    await section().findByText('No interviews added.')
    expect(section().getByRole('button', { name: 'Add interview' })).toBeDisabled()
  })
})
