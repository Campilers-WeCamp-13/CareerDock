import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

import InsightsBreakdownTable from '../components/InsightsBreakdownTable'

afterEach(cleanup)

const rows = [
  { label: 'LINKEDIN', count: 7 },
  { label: 'TOPCV', count: 2 },
]

describe('the breakdown table', () => {
  it('prints the label and its count, the two the schema defines', () => {
    render(<InsightsBreakdownTable head="Platform" items={rows} empty="None." />)

    expect(screen.getAllByRole('columnheader').map(cell => cell.textContent))
      .toEqual(['Platform', 'Applications'])
    expect(within(screen.getByRole('row', { name: /LINKEDIN/ })).getAllByRole('cell')
      .map(cell => cell.textContent)).toEqual(['LINKEDIN', '7'])
  })

  it('marks a row too small to draw a conclusion from', () => {
    render(<InsightsBreakdownTable head="Platform" items={rows} empty="None." />)

    expect(screen.getByRole('row', { name: /TOPCV/ })).toHaveTextContent('(small sample)')
    expect(screen.getByRole('row', { name: /LINKEDIN/ })).not.toHaveTextContent('(small sample)')
  })

  it('says there is nothing rather than drawing an empty frame', () => {
    render(<InsightsBreakdownTable head="Platform" items={[]} empty="No applications." />)

    expect(screen.getByText('No applications.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('carries its caption with the table', () => {
    render(<InsightsBreakdownTable
      head="Platform"
      items={rows}
      caption="Not a conversion rate."
      empty="None."
    />)

    expect(screen.getByRole('table', { name: 'Not a conversion rate.' })).toBeInTheDocument()
  })
})
