import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'

import { AuthContext } from '../../auth/context/AuthContext'
import JobSearchInsightsPage from '../pages/JobSearchInsightsPage'
import { getInsights } from '../services/insightsService'

vi.mock('../services/insightsService', () => ({ getInsights: vi.fn() }))

const USER = { id: 1, email: 'tester@example.com' }

// A bar is a way into the filtered list, so the tests have to see where a click
// went. Rendering the probe beside the page is enough: nothing here routes.
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}

const PAYLOAD = {
  range: '60',
  from: '2026-10-30',
  to: '2026-12-28',
  applications: 12,
  interviews: { count: 4, applications: 3 },
  offers: { count: 1, percent: 8 },
  followUpCompletion: { completed: 3, tracked: 5, percent: 60 },
  breakdown: {
    pipeline: { APPLIED: 6, IN_PROGRESS: 2, INTERVIEW: 2, OFFER: 1, REJECTED: 1 },
    platforms: [{ label: 'LINKEDIN', count: 7 }, { label: 'OTHER', count: 5 }],
    positions: [{ label: 'Backend Intern', count: 9 }],
    platformsTotal: 2,
    positionsTotal: 1,
    interviewStatus: { SCHEDULED: 2, COMPLETED: 2, CANCELLED: 0 },
    followUpStatus: { OPEN: 1, OVERDUE: 1, COMPLETED: 3 },
  },
  awaiting: { thresholdDays: 14, count: 2 },
  momentum: [{ date: '2026-12-01', count: 3 }],
}

beforeEach(() => {
  getInsights.mockReset()
  getInsights.mockResolvedValue(PAYLOAD)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderPage(user = USER) {
  render(
    <AuthContext.Provider value={{ user }}>
      <MemoryRouter>
        <JobSearchInsightsPage />
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const stat = name => within(screen.getByRole('article', { name }))
const breakdown = () => within(screen.getByLabelText('Breakdown'))

describe('the insights page', () => {
  it('loads the default range and says which dates it covers', async () => {
    renderPage()
    expect(await screen.findByText('30 Oct 2026 – 28 Dec 2026')).toBeInTheDocument()
    expect(getInsights).toHaveBeenCalledWith(USER, '60')
    expect(screen.getByRole('combobox', { name: 'Applications' })).toHaveValue('60')
  })

  it('shows the headline numbers with what qualifies each one', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 – 28 Dec 2026')

    expect(stat('Applications').getByRole('heading')).toHaveTextContent('12')
    expect(stat('Interviews').getByText('Across 3 applications')).toBeInTheDocument()
    expect(stat('Current offers').getByRole('heading')).toHaveTextContent('1')
    expect(stat('Current offers').getByText('8% of selected applications')).toBeInTheDocument()
    expect(stat('Follow-up completion').getByRole('heading')).toHaveTextContent('60%')
    expect(stat('Follow-up completion').getByText('3 of 5 tracked tasks in cohort'))
      .toBeInTheDocument()
  })

  it('refetches when the range changes, rather than filtering what it has', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 – 28 Dec 2026')

    getInsights.mockResolvedValue({ ...PAYLOAD, range: '30', from: '2026-11-29', applications: 4 })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Applications' }), '30')

    await waitFor(() => expect(stat('Applications').getByRole('heading')).toHaveTextContent('4'))
    expect(getInsights).toHaveBeenLastCalledWith(USER, '30')
  })

  it('says "everything up to" when the range has no start date', async () => {
    getInsights.mockResolvedValue({ ...PAYLOAD, range: 'all', from: null })
    renderPage()
    expect(await screen.findByText('All recorded applications')).toBeInTheDocument()
  })

  it('shows a rate of nothing as a dash, never as zero per cent', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      applications: 0,
      offers: { count: 0, percent: null },
      followUpCompletion: { completed: 0, tracked: 0, percent: null },
    })
    renderPage()
    await screen.findByText('30 Oct 2026 – 28 Dec 2026')

    expect(stat('Current offers').getByText('No applications in this cohort'))
      .toBeInTheDocument()
    expect(stat('Follow-up completion').getByRole('heading')).toHaveTextContent('—')
  })

  // AC-INS-11, 12: one panel, five dimensions, one question at a time.
  it('breaks the cohort down by whichever of the five is chosen', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 – 28 Dec 2026')

    const chooser = screen.getByRole('combobox', { name: 'Break down by' })
    expect([...chooser.options].map(option => option.textContent)).toEqual([
      'Pipeline status', 'Platform', 'Position', 'Interview status', 'Follow-up status',
    ])
    expect(chooser).toHaveValue('pipeline')

    // Funnel order, so Offer sits before Rejected.
    expect(breakdown().getAllByRole('listitem').map(row => row.textContent.replace(/\D+/g, '')))
      .toEqual(['6', '2', '2', '1', '1'])

    await userEvent.selectOptions(chooser, 'platform')
    expect(breakdown().getByText('Other')).toBeInTheDocument()

    await userEvent.selectOptions(chooser, 'position')
    expect(breakdown().getByText('Backend Intern')).toBeInTheDocument()
    expect(screen.getByText('Grouped by recorded job title, ignoring capitalization'))
      .toBeInTheDocument()

    await userEvent.selectOptions(chooser, 'interview')
    expect(breakdown().getAllByRole('listitem').map(row => row.textContent.replace(/\D+/g, '')))
      .toEqual(['2', '2', '0'])

    await userEvent.selectOptions(chooser, 'followUp')
    expect(breakdown().getByText('Overdue')).toBeInTheDocument()
  })

  // The API sends the code the contract defines; the reader should see the
  // name the Applications page uses for it.
  it('shows a platform under the name the rest of the app gives it', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      breakdown: {
        ...PAYLOAD.breakdown,
        platforms: [
          { label: 'LINKEDIN', count: 7 },
          { label: 'TOPCV', count: 4 },
          { label: 'ITVIEC', count: 2 },
          { label: 'OTHER', count: 1 },
          // Not a code this build knows: it is printed as it arrived.
          { label: 'NEWBOARD', count: 1 },
        ],
      },
    })
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Break down by' }), 'platform',
    )
    expect(breakdown().getAllByRole('listitem').map(row => row.textContent.replace(/^\d+/, '')))
      .toEqual(['LinkedIn', 'TopCV', 'ITviec', 'Other', 'NEWBOARD'])
  })

  // AC-INS-13: every bar is a way into the applications it counts.
  it('opens the matching filtered list from a bar', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')
    const chooser = screen.getByRole('combobox', { name: 'Break down by' })

    await userEvent.click(screen.getByRole('button', { name: 'Show applications for Applied' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/applications?status=APPLIED')

    // The link carries the platform code the API filters on, not its label.
    await userEvent.selectOptions(chooser, 'platform')
    await userEvent.click(screen.getByRole('button', { name: 'Show applications for LinkedIn' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/applications?platform=LINKEDIN')

    await userEvent.selectOptions(chooser, 'position')
    await userEvent.click(
      screen.getByRole('button', { name: 'Show applications for Backend Intern' }),
    )
    expect(screen.getByTestId('location'))
      .toHaveTextContent('/applications?keyword=Backend%20Intern')
  })

  // The last two count linked records, not applications, so there is no
  // application filter to open and the rows are plain bars that say why.
  it('does not pretend a record count opens an application filter', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Break down by' }), 'interview',
    )
    // The "All applications" shortcut lives in the header; the rows do not.
    expect(within(breakdown().getByRole('list')).queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText(/so a bar has no application filter to open/))
      .toBeInTheDocument()
  })

  // AC-INS-12 and AC-INS-14, 15: the two ways out of the page that do not
  // depend on which bar was clicked.
  it('offers the unfiltered list and the Awaiting view in the board', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')

    await userEvent.click(screen.getByRole('button', { name: 'All applications' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/applications')

    expect(screen.getByRole('link', { name: /Review all Awaiting in Kanban/ }))
      .toHaveAttribute('href', '/board?awaiting=1')
  })

  it('says how many rows were cut from a top list', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      breakdown: { ...PAYLOAD.breakdown, platformsTotal: 14 },
    })
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Break down by' }), 'platform',
    )
    expect(screen.getByText('Top 2 of 14 platforms')).toBeInTheDocument()
  })

  it('plots momentum from the same payload', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 – 28 Dec 2026')
    expect(screen.getByRole('heading', { name: 'Application momentum' })).toBeInTheDocument()
    expect(screen.getByText('3 applications in this period')).toBeInTheDocument()
  })

  it('says in words what each breakdown does and does not prove', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 \u2013 28 Dec 2026')
    const chooser = screen.getByRole('combobox', { name: 'Break down by' })

    expect(within(screen.getByLabelText('Waiting on a reply'))
      .getByText(/no recorded status change for at least 14 days/))
      .toHaveTextContent('This does not prove rejection.')

    expect(breakdown().getByText(/Each record appears once at its current status/))
      .toBeInTheDocument()

    await userEvent.selectOptions(chooser, 'interview')
    expect(breakdown().getByText(/2 completed interview records/))
      .toHaveTextContent('Completion does not imply a successful interview or an offer.')

    await userEvent.selectOptions(chooser, 'followUp')
    expect(breakdown().getByText(/1 of 5 recorded tasks are overdue/))
      .toHaveTextContent('Completion reflects task status, not whether an employer responded')
  })

  it('states what the numbers are counted from, once, above the panels', async () => {
    renderPage()
    expect(await screen.findByText(/As of 28 Dec 2026/))
      .toHaveTextContent('All metrics use the selected application cohort except the momentum chart.')
  })

  it('compares the last seven days with the seven before them', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      momentum: [
        { date: '2026-12-16', count: 4 },
        { date: '2026-12-24', count: 1 },
      ],
    })
    renderPage()

    const pace = await screen.findByText(/1 application in the last 7 days/)
    expect(pace.closest('p')).toHaveTextContent('3 fewer than the preceding 7 days (4).')
  })

  it('offers a retry when the load fails', async () => {
    getInsights.mockRejectedValueOnce(new Error('offline'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your insights.')

    getInsights.mockResolvedValue(PAYLOAD)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('30 Oct 2026 – 28 Dec 2026')).toBeInTheDocument()
  })

  it('asks for nothing until there is a user', () => {
    renderPage(null)
    expect(getInsights).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Job search insights' })).toBeInTheDocument()
  })
})
