import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import InsightsBarList from '../components/InsightsBarList'

afterEach(cleanup)

const rows = () => screen.getAllByRole('listitem')
const fillOf = row => row.querySelector('.insights-bar-fill')

describe('a bar list', () => {
  it('prints every value beside its bar, so no number needs a hover', () => {
    render(<InsightsBarList items={[
      { key: 'a', label: 'LinkedIn', count: 4 },
      { key: 'b', label: 'TopCV', count: 1 },
    ]} />)

    expect(within(rows()[0]).getByText('LinkedIn')).toBeInTheDocument()
    expect(within(rows()[0]).getByText('4')).toBeInTheDocument()
    expect(within(rows()[1]).getByText('1')).toBeInTheDocument()
  })

  it('reads each bar against the largest row, not against the total', () => {
    render(<InsightsBarList items={[
      { key: 'a', label: 'Applied', count: 10 },
      { key: 'b', label: 'Offer', count: 5 },
    ]} />)

    expect(fillOf(rows()[0])).toHaveStyle({ width: '100%' })
    expect(fillOf(rows()[1])).toHaveStyle({ width: '50%' })
  })

  it('takes an explicit scale when several lists must be comparable', () => {
    render(<InsightsBarList items={[{ key: 'a', label: 'Applied', count: 5 }]} scale={10} />)
    expect(fillOf(rows()[0])).toHaveStyle({ width: '50%' })
  })

  it('keeps a small count visible instead of rounding it away', () => {
    render(<InsightsBarList items={[
      { key: 'a', label: 'Applied', count: 400 },
      { key: 'b', label: 'Offer', count: 1 },
    ]} />)
    expect(fillOf(rows()[1])).toHaveStyle({ width: '2%' })
  })

  it('draws nothing at all for a zero', () => {
    render(<InsightsBarList items={[
      { key: 'a', label: 'Applied', count: 3 },
      { key: 'b', label: 'Offer', count: 0 },
    ]} />)
    expect(fillOf(rows()[1])).toHaveStyle({ width: '0%' })
  })

  it('carries the row key as the series, so a filter cannot repaint a stage', () => {
    render(<InsightsBarList items={[{ key: 'OFFER', label: 'Offer', count: 2, series: 'OFFER' }]} />)
    expect(fillOf(rows()[0])).toHaveAttribute('data-series', 'OFFER')
  })

  it('says what is missing rather than drawing an empty frame', () => {
    render(<InsightsBarList items={[]} empty="No platforms recorded yet." />)
    expect(screen.getByText('No platforms recorded yet.')).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })
})
