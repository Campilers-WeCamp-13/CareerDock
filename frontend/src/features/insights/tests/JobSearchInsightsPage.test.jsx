import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { AuthContext } from '../../auth/context/AuthContext'
import JobSearchInsightsPage from '../pages/JobSearchInsightsPage'
import { getInsights } from '../services/insightsService'

vi.mock('../services/insightsService', () => ({ getInsights: vi.fn() }))

const USER = { id: 1, email: 'tester@example.com' }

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
    platforms: [{ label: 'LINKEDIN', count: 7 }, { label: 'VietnamWorks', count: 5 }],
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
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const stat = name => within(screen.getByLabelText(name))

describe('the insights page', () => {
  it('loads the default range and says which dates it covers', async () => {
    renderPage()
    expect(await screen.findByText('30 Oct 2026 to 28 Dec 2026')).toBeInTheDocument()
    expect(getInsights).toHaveBeenCalledWith(USER, '60')
    expect(screen.getByLabelText(/Range/)).toHaveValue('60')
  })

  it('shows the headline numbers with what qualifies each one', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 to 28 Dec 2026')

    expect(stat('Applications').getByRole('heading')).toHaveTextContent('12')
    expect(stat('Interviews').getByText('Across 3 applications')).toBeInTheDocument()
    expect(stat('Offer rate').getByRole('heading')).toHaveTextContent('8%')
    expect(stat('Offer rate').getByText('1 offer so far')).toBeInTheDocument()
    expect(stat('Follow-ups done').getByText('3 of 5 tracked')).toBeInTheDocument()
    expect(stat('Awaiting a reply').getByText('No change for 14+ days')).toBeInTheDocument()
  })

  it('refetches when the range changes, rather than filtering what it has', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 to 28 Dec 2026')

    getInsights.mockResolvedValue({ ...PAYLOAD, range: '30', from: '2026-11-29', applications: 4 })
    await userEvent.selectOptions(screen.getByLabelText(/Range/), '30')

    await waitFor(() => expect(stat('Applications').getByRole('heading')).toHaveTextContent('4'))
    expect(getInsights).toHaveBeenLastCalledWith(USER, '30')
  })

  it('says "everything up to" when the range has no start date', async () => {
    getInsights.mockResolvedValue({ ...PAYLOAD, range: 'all', from: null })
    renderPage()
    expect(await screen.findByText('Everything up to 28 Dec 2026')).toBeInTheDocument()
  })

  it('shows a rate of nothing as a dash, never as zero per cent', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      applications: 0,
      offers: { count: 0, percent: null },
      followUpCompletion: { completed: 0, tracked: 0, percent: null },
    })
    renderPage()
    await screen.findByText('30 Oct 2026 to 28 Dec 2026')

    expect(stat('Offer rate').getByRole('heading')).toHaveTextContent('—')
    expect(stat('Follow-ups done').getByRole('heading')).toHaveTextContent('—')
  })

  it('breaks the cohort down by stage, platform and job title', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 to 28 Dec 2026')

    const pipeline = within(screen.getByLabelText('Pipeline'))
    expect(pipeline.getByText('Applied')).toBeInTheDocument()
    // Funnel order, so Offer sits before Rejected.
    expect(pipeline.getAllByRole('listitem').map(row => row.textContent.replace(/\D+/g, '')))
      .toEqual(['6', '2', '2', '1', '1'])

    expect(within(screen.getByLabelText('Where you applied')).getByText('VietnamWorks'))
      .toBeInTheDocument()
    expect(within(screen.getByLabelText('What you applied for')).getByText('Backend Intern'))
      .toBeInTheDocument()
  })

  it('says how many rows were cut from a top list', async () => {
    getInsights.mockResolvedValue({
      ...PAYLOAD,
      breakdown: { ...PAYLOAD.breakdown, platformsTotal: 14 },
    })
    renderPage()
    expect(await screen.findByText('Top 2 of 14 platforms.')).toBeInTheDocument()
  })

  it('plots momentum from the same payload', async () => {
    renderPage()
    await screen.findByText('30 Oct 2026 to 28 Dec 2026')
    expect(screen.getByRole('heading', { name: 'Applications over time' })).toBeInTheDocument()
    expect(screen.getByText('3 applications in this period')).toBeInTheDocument()
  })

  it('offers a retry when the load fails', async () => {
    getInsights.mockRejectedValueOnce(new Error('offline'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your insights.')

    getInsights.mockResolvedValue(PAYLOAD)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('30 Oct 2026 to 28 Dec 2026')).toBeInTheDocument()
  })

  it('asks for nothing until there is a user', () => {
    renderPage(null)
    expect(getInsights).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Job search insights' })).toBeInTheDocument()
  })
})
