import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MomentumChart from '../components/MomentumChart'

afterEach(cleanup)

const DEC = Array.from({ length: 6 }, (_, index) => ({
  date: `2026-12-0${index + 1}`,
  count: index + 1,
}))

// One focusable slot per period on the line: the plot's hit targets.
const points = () => screen.getAllByRole('img')

describe('the momentum chart', () => {
  // AC-INS-07: weeks are the default scale.
  it('groups by week out of the box and totals the period', () => {
    render(<MomentumChart entries={DEC} />)
    expect(screen.getByLabelText(/Group by/)).toHaveValue('week')
    expect(screen.getByText('21 applications in this period')).toBeInTheDocument()
    // 1 to 6 December 2026 all fall in the week that starts Monday 30 November.
    expect(points()).toHaveLength(1)
    expect(points()[0]).toHaveAttribute('aria-label', 'Week of 30 Nov 2026: 21 applications')
  })

  // AC-INS-08: a chart that ends at the last application says nothing about
  // the weeks of silence since, which is the fact worth reading.
  it('runs to the week the reader is in, not the last application', () => {
    render(<MomentumChart entries={DEC} today="2026-12-28" />)

    expect(points()).toHaveLength(5)
    expect(points()[0]).toHaveAttribute('aria-label', 'Week of 30 Nov 2026: 21 applications')
    expect(points()[4]).toHaveAttribute('aria-label', 'Week of 28 Dec 2026: 0 applications')
    expect(screen.getByText('21 applications in this period')).toBeInTheDocument()
  })

  it('groups by month when asked', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'month')
    expect(points()).toHaveLength(1)
    expect(points()[0]).toHaveAttribute('aria-label', 'Dec 2026: 21 applications')
  })

  // AC-INS-08: a period nobody applied in is a zero on the line, not a gap.
  it('plots an empty period as a zero rather than leaving it out', async () => {
    render(<MomentumChart entries={[{ date: '2026-09-10', count: 2 }, { date: '2026-12-10', count: 1 }]} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'month')

    expect(points().map(point => point.getAttribute('aria-label'))).toEqual([
      'Sep 2026: 2 applications',
      'Oct 2026: 0 applications',
      'Nov 2026: 0 applications',
      'Dec 2026: 1 application',
    ])
  })

  it('regroups by day without reloading anything', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(points()).toHaveLength(6)
    expect(points()[0]).toHaveAttribute('aria-label', '1 Dec 2026: 1 application')
  })

  it('names every column for a screen reader, so the shape is not the only cue', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(points().map(point => point.getAttribute('aria-label'))).toContain(
      '6 Dec 2026: 6 applications',
    )
  })

  it('shows a value on hover and on keyboard focus alike', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')

    fireEvent.pointerEnter(points()[2])
    expect(screen.getByRole('status')).toHaveTextContent('3 applications')
    expect(screen.getByRole('status')).toHaveTextContent('3 Dec 2026')

    fireEvent.pointerLeave(points()[2])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    fireEvent.focus(points()[0])
    expect(screen.getByRole('status')).toHaveTextContent('1 application')
  })

  it('labels the peak directly, and no other point', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(screen.getAllByText('6', { selector: '.insights-column-peak' })).toHaveLength(1)
  })

  it('carries every value in the plot, with no table under it', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')

    // The table view was dropped from the panel; each slot still names its own
    // period and count, so no value is reachable by hovering alone.
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(points()).toHaveLength(6)
    expect(points().map(point => point.getAttribute('aria-label'))).toEqual([
      '1 Dec 2026: 1 application',
      '2 Dec 2026: 2 applications',
      '3 Dec 2026: 3 applications',
      '4 Dec 2026: 4 applications',
      '5 Dec 2026: 5 applications',
      '6 Dec 2026: 6 applications',
    ])
  })

  it('steps back a period and comes forward again', async () => {
    // Twenty months, so a twelve-month window leaves eight behind it.
    const entries = Array.from({ length: 20 }, (_, index) => ({
      date: `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`,
      count: 1,
    }))
    render(<MomentumChart entries={entries} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'month')

    const older = screen.getByRole('button', { name: 'Show the period before' })
    const newer = screen.getByRole('button', { name: 'Show the period after' })
    expect(newer).toBeDisabled()

    await userEvent.click(older)
    expect(points()[0]).toHaveAttribute('aria-label', 'Jan 2025: 1 application')
    expect(older).toBeDisabled()

    await userEvent.click(newer)
    expect(points().at(-1)).toHaveAttribute('aria-label', 'Aug 2026: 1 application')
  })

  it('returns to the newest period when the grouping changes', async () => {
    const entries = Array.from({ length: 20 }, (_, index) => ({
      date: `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`,
      count: 1,
    }))
    render(<MomentumChart entries={entries} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show the period before' }))
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'year')

    expect(screen.getByRole('button', { name: 'Show the period after' })).toBeDisabled()
    expect(points().map(point => point.getAttribute('aria-label')))
      .toEqual(['2025: 12 applications', '2026: 8 applications'])
  })

  it('says so when there is nothing to plot', () => {
    render(<MomentumChart entries={[]} />)
    expect(screen.getByText('No applications recorded yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
