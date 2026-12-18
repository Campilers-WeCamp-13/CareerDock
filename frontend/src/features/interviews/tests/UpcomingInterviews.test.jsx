import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import UpcomingInterviews from '../components/UpcomingInterviews'
import { DEFAULT_INTERVIEW_FILTERS } from '../utils/interviewFilters'
import { INTERVIEW_COLORS } from '../interviewConstants'

const RECORD = {
  id: 1, applicationId: 1, round: 'Technical', interviewDate: '2099-12-19',
  interviewTime: '16:30', timeFormat: '24h', durationMinutes: 30,
}

function renderUpcoming(overrides) {
  render(
    <MemoryRouter>
      <UpcomingInterviews
        records={[{ ...RECORD, ...overrides }]}
        applications={[{ id: 1, companyName: 'Acme', jobTitle: 'Developer' }]}
        filters={DEFAULT_INTERVIEW_FILTERS}
        onFiltersChange={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    </MemoryRouter>,
  )
  return screen.getByRole('listitem')
}

afterEach(cleanup)

describe('Upcoming interview presentation', () => {
  it.each(INTERVIEW_COLORS.map(({ value }) => value))('uses the calendar color %s', color => {
    expect(renderUpcoming({ color })).toHaveAttribute('data-color', color)
  })

  it.each([undefined, 'invalid'])('falls back to blue for color %s', color => {
    expect(renderUpcoming({ color })).toHaveAttribute('data-color', 'blue')
  })

  it.each([
    [30, '30 minutes before'],
    [60, '1 hour before'],
    [1440, '1 day before'],
    [2880, '2 days before'],
  ])('shows a saved reminder of %s minutes', (reminderMinutes, label) => {
    const row = renderUpcoming({ reminderMinutes })
    expect(within(row).getByText(`Reminder ${label}`)).toBeInTheDocument()
  })

  it.each([0, undefined, 999, null])('hides reminder text for opt-out or invalid value %s', reminderMinutes => {
    const row = renderUpcoming({ reminderMinutes })
    expect(within(row).queryByText(/^Reminder /)).not.toBeInTheDocument()
  })
})
