import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

import InsightsBreakdownTable from '../components/InsightsBreakdownTable'

afterEach(cleanup)

const rows = [
  { label: 'LINKEDIN', count: 7, interviewApplications: 3, offers: 1 },
  { label: 'TOPCV', count: 2, interviewApplications: 0, offers: 0 },
]

describe('the breakdown table', () => {
  it('prints every measure the payload carries', () => {
    render(<InsightsBreakdownTable head="Platform" items={rows} empty="None." />)

    expect(screen.getAllByRole('columnheader').map(cell => cell.textContent))
      .toEqual(['Platform', 'Applications', 'Applications with interviews', 'Current offers'])
    expect(within(screen.getByRole('row', { name: /LINKEDIN/ })).getAllByRole('cell')
      .map(cell => cell.textContent)).toEqual(['LINKEDIN', '7', '3', '1'])
  })

  it('marks a row too small to draw a conclusion from', () => {
    render(<InsightsBreakdownTable head="Platform" items={rows} empty="None." />)

    expect(screen.getByRole('row', { name: /TOPCV/ })).toHaveTextContent('(small sample)')
    expect(screen.getByRole('row', { name: /LINKEDIN/ })).not.toHaveTextContent('(small sample)')
  })

  // The two extra measures are not in the agreed schema: a real response that
  // leaves them out must not turn into a column of zeroes.
  it('drops the extra columns when the payload has only counts', () => {
    render(<InsightsBreakdownTable
      head="Position"
      items={[{ label: 'Backend Intern', count: 9 }]}
      empty="None."
    />)

    expect(screen.getAllByRole('columnheader').map(cell => cell.textContent))
      .toEqual(['Position', 'Applications'])
    expect(screen.queryByText('Current offers')).not.toBeInTheDocument()
  })

  it('drops them when only some rows carry them', () => {
    render(<InsightsBreakdownTable
      head="Platform"
      items={[rows[0], { label: 'TOPCV', count: 2 }]}
      empty="None."
    />)

    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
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
