import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MomentumChart from '../components/MomentumChart'

afterEach(cleanup)

const DEC = Array.from({ length: 6 }, (_, index) => ({
  date: `2026-12-0${index + 1}`,
  count: index + 1,
}))

const columns = () => screen.getAllByRole('img')

describe('the momentum chart', () => {
  it('groups by month out of the box and totals the period', () => {
    render(<MomentumChart entries={DEC} />)
    expect(screen.getByLabelText(/Group by/)).toHaveValue('month')
    expect(screen.getByText('21 applications in this period')).toBeInTheDocument()
    expect(columns()).toHaveLength(1)
    expect(columns()[0]).toHaveAttribute('aria-label', 'Dec 2026: 21 applications')
  })

  it('regroups by day without reloading anything', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(columns()).toHaveLength(6)
    expect(columns()[0]).toHaveAttribute('aria-label', '1 Dec 2026: 1 application')
  })

  it('names every column for a screen reader, so the shape is not the only cue', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(columns().map(column => column.getAttribute('aria-label'))).toContain(
      '6 Dec 2026: 6 applications',
    )
  })

  it('shows a value on hover and on keyboard focus alike', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')

    fireEvent.pointerEnter(columns()[2])
    expect(screen.getByRole('status')).toHaveTextContent('3 applications')
    expect(screen.getByRole('status')).toHaveTextContent('3 Dec 2026')

    fireEvent.pointerLeave(columns()[2])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    fireEvent.focus(columns()[0])
    expect(screen.getByRole('status')).toHaveTextContent('1 application')
  })

  it('labels the peak directly, and no other column', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')
    expect(screen.getAllByText('6', { selector: '.insights-column-peak' })).toHaveLength(1)
  })

  it('offers a table view with every value in it', async () => {
    render(<MomentumChart entries={DEC} />)
    await userEvent.selectOptions(screen.getByLabelText(/Group by/), 'day')

    const table = screen.getByRole('table')
    expect(within(table).getByRole('rowheader', { name: '1 Dec 2026' })).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(7)
  })

  it('steps back a period and comes forward again', async () => {
    // Twenty months, so a twelve-month window leaves eight behind it.
    const entries = Array.from({ length: 20 }, (_, index) => ({
      date: `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`,
      count: 1,
    }))
    render(<MomentumChart entries={entries} />)

    const older = screen.getByRole('button', { name: 'Show the period before' })
    const newer = screen.getByRole('button', { name: 'Show the period after' })
    expect(newer).toBeDisabled()

    await userEvent.click(older)
    expect(columns()[0]).toHaveAttribute('aria-label', 'Jan 2025: 1 application')
    expect(older).toBeDisabled()

    await userEvent.click(newer)
    expect(columns().at(-1)).toHaveAttribute('aria-label', 'Aug 2026: 1 application')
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
    expect(columns().map(column => column.getAttribute('aria-label')))
      .toEqual(['2025: 12 applications', '2026: 8 applications'])
  })

  it('says so when there is nothing to plot', () => {
    render(<MomentumChart entries={[]} />)
    expect(screen.getByText('No applications recorded yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
