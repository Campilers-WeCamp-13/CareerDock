import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InsightsColumnChart from '../components/InsightsColumnChart'

const columns = () => screen.getAllByRole('listitem')
const heightOf = label =>
  screen.getByTitle(label).parentElement.querySelector('.insights-vbar-fill').style.height

describe('the breakdown column chart', () => {
  it('draws a column per row, with its value above its name', () => {
    render(<InsightsColumnChart items={[
      { key: 'APPLIED', label: 'Applied', count: 6 },
      { key: 'OFFER', label: 'Offer', count: 2 },
    ]} />)

    expect(columns()).toHaveLength(2)
    // The value leads: it sits above the column, the name below it.
    expect(columns()[0]).toHaveTextContent(/^6Applied$/)
    expect(columns()[1]).toHaveTextContent(/^2Offer$/)
  })

  it('measures every column against the tallest, not against the total', () => {
    render(<InsightsColumnChart items={[
      { key: 'a', label: 'Applied', count: 8 },
      { key: 'b', label: 'Offer', count: 4 },
    ]} />)

    expect(heightOf('Applied')).toBe('100%')
    expect(heightOf('Offer')).toBe('50%')
  })

  it('measures against a given scale when the rows share one', () => {
    render(<InsightsColumnChart items={[{ key: 'a', label: 'Applied', count: 5 }]} scale={10} />)
    expect(heightOf('Applied')).toBe('50%')
  })

  it('keeps a recorded count visible and leaves a zero at nothing', () => {
    render(<InsightsColumnChart items={[
      { key: 'a', label: 'Applied', count: 40 },
      { key: 'b', label: 'Offer', count: 1 },
      { key: 'c', label: 'Rejected', count: 0 },
    ]} />)

    // One of forty is under the floor, so it draws at the floor rather than
    // vanishing; nothing recorded draws nothing.
    expect(heightOf('Offer')).toBe('3%')
    expect(heightOf('Rejected')).toBe('0%')
  })

  it('takes its colour from the row, never from its rank', () => {
    render(<InsightsColumnChart items={[
      { key: 'OFFER', label: 'Offer', count: 2, series: 'OFFER' },
      { key: 'APPLIED', label: 'Applied', count: 9, series: 'APPLIED' },
    ]} />)

    expect(screen.getByTitle('Offer').parentElement.querySelector('.insights-vbar-fill'))
      .toHaveAttribute('data-series', 'OFFER')
  })

  it('opens the list a column stands for when it is selectable', async () => {
    const onSelect = vi.fn()
    render(<InsightsColumnChart
      items={[{ key: 'APPLIED', label: 'Applied', count: 6 }]}
      onSelect={onSelect}
      selectLabel={label => `Show applications for ${label}`}
    />)

    await userEvent.click(screen.getByRole('button', { name: 'Show applications for Applied' }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ key: 'APPLIED' }))
  })

  it('is not a button when there is no list to open', () => {
    render(<InsightsColumnChart items={[{ key: 'OPEN', label: 'Open', count: 3 }]} />)
    expect(within(screen.getByRole('list')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('says so rather than drawing an empty plot', () => {
    render(<InsightsColumnChart items={[]} empty="No platforms recorded yet." />)
    expect(screen.getByText('No platforms recorded yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('prints a unit beside the value when the rows carry one', () => {
    render(<InsightsColumnChart items={[{ key: 'a', label: 'Open', count: 3 }]} unit="tasks" />)
    expect(screen.getByRole('listitem')).toHaveTextContent('3 tasks')
  })
})
