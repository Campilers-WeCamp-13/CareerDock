import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import StatusTimeline from '../components/StatusTimeline'

const base = {
  appliedDate: '2026-12-01',
  inProgressDate: null,
  interviewDate: null,
  offerDate: null,
  status: 'APPLIED',
}

const renderTimeline = overrides =>
  render(<StatusTimeline application={{ ...base, ...overrides }} />)

afterEach(cleanup)

describe('status timeline card', () => {
  it('lists the four stages with their dates', () => {
    renderTimeline({ status: 'INTERVIEW', inProgressDate: '2026-12-05', interviewDate: '2026-12-10' })
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('01 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('10 Dec 2026')).toBeInTheDocument()
  })

  it('marks the current stage for assistive technology', () => {
    renderTimeline({ status: 'IN_PROGRESS', inProgressDate: '2026-12-05' })
    const current = screen.getByRole('listitem', { current: 'step' })
    expect(current).toHaveAttribute('data-state', 'current')
    expect(current).toHaveAccessibleName(/In Progress: current stage/)
  })

  it('shows an em dash and says "no date" for an empty stage', () => {
    renderTimeline()
    expect(screen.getAllByText('—')).toHaveLength(3)
    expect(screen.getByRole('listitem', { name: /Offer: not reached, no date/ })).toBeInTheDocument()
  })

  it('explains a rejection and names the stage it reached', () => {
    renderTimeline({ status: 'REJECTED', inProgressDate: '2026-12-05' })
    expect(screen.getByRole('status'))
      .toHaveTextContent('This application was rejected after reaching in progress.')
    expect(screen.queryByRole('listitem', { current: 'step' })).not.toBeInTheDocument()
  })

  it('celebrates reaching the offer stage', () => {
    renderTimeline({ status: 'OFFER', offerDate: '2026-12-20' })
    expect(screen.getByRole('status')).toHaveTextContent('reached the offer stage')
  })

  it('shows no outcome banner while the application is still in progress', () => {
    renderTimeline({ status: 'INTERVIEW' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('explains that dates are filled automatically and stay editable', () => {
    renderTimeline()
    expect(screen.getByText(/fills that stage's date with today/)).toBeInTheDocument()
  })

  it('offers a manual edit when the page handles it', async () => {
    const onEditDates = vi.fn()
    render(<StatusTimeline application={base} onEditDates={onEditDates} />)
    await userEvent.click(screen.getByRole('button', { name: /Edit dates/ }))
    expect(onEditDates).toHaveBeenCalled()
  })

  it('stays read-only without an edit handler', () => {
    renderTimeline()
    expect(screen.queryByRole('button', { name: /Edit dates/ })).not.toBeInTheDocument()
  })
})
