import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import InterviewCalendar from '../components/InterviewCalendar'

const NOW = Date.parse('2026-12-17T08:00:00+07:00')
const APPLICATIONS = [{ id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' }]
const RECORDS = [
  { id: 1, applicationId: 1, round: 'HR Round', interviewDate: '2026-12-17', interviewTime: '10:00', timeFormat: '24h', durationMinutes: 30, status: 'SCHEDULED', color: 'orange' },
  { id: 2, applicationId: 1, round: 'Technical Round', interviewDate: '2026-12-17', interviewTime: '10:15', timeFormat: '12h', durationMinutes: 90, status: 'CANCELLED' },
  { id: 3, applicationId: 1, round: 'Early Round', interviewDate: '2026-12-17', interviewTime: '05:00', timeFormat: '24h', durationMinutes: 60, status: 'COMPLETED', color: 'green' },
  { id: 4, applicationId: 1, round: 'Another Round', interviewDate: '2026-12-17', interviewTime: '22:00', timeFormat: '24h', durationMinutes: 60, status: 'SCHEDULED', color: 'purple' },
  { id: 5, applicationId: 1, round: 'Outside Week', interviewDate: '2026-12-25', interviewTime: '11:00', timeFormat: '24h', durationMinutes: 45, status: 'SCHEDULED' },
]
afterEach(cleanup)

function setup(overrides = {}) {
  const props = { records: RECORDS, allRecords: RECORDS, applications: APPLICATIONS, now: NOW,
    canAdd: true, onEdit: vi.fn(), onAdd: vi.fn(), ...overrides }
  const result = render(<InterviewCalendar {...props} />)
  return { ...props, update: next => result.rerender(<InterviewCalendar {...props} {...next} />) }
}

const region = () => within(screen.getByRole('region', { name: 'Calendar' }))
const view = value => fireEvent.change(region().getByRole('combobox', { name: 'Calendar view' }), { target: { value } })
const nav = name => fireEvent.click(region().getByRole('button', { name }))
const period = () => region().getByTestId('calendar-period')

describe('InterviewCalendar', () => {
  it('uses Week and GMT+7 by default, renders all 24 hours and positions overlapping event durations', () => {
    setup()
    expect(region().getByRole('combobox')).toHaveValue('week')
    expect(period()).toHaveTextContent('14 Dec 2026 – 20 Dec 2026')
    expect(region().getByText('Colors match your interview preferences.')).toBeInTheDocument()
    expect(region().queryByText('Scheduled interview')).not.toBeInTheDocument()
    expect(region().getByText('GMT+7')).toBeInTheDocument()
    expect(region().getByText('00:00')).toBeInTheDocument()
    expect(region().getByText('23:00')).toBeInTheDocument()
    expect(region().getAllByRole('button', { name: /^Edit / })).toHaveLength(4)
    expect(region().queryByText('Outside Week')).not.toBeInTheDocument()
    const first = region().getByRole('button', { name: /^Edit HR Round/ })
    const second = region().getByRole('button', { name: /^Edit Technical Round/ })
    expect(first).toHaveStyle({ top: '720px', height: '36px', width: '50%', left: '0%' })
    expect(second).toHaveStyle({ top: '738px', height: '108px', width: '50%', left: '50%' })
    expect(first).toHaveAttribute('data-color', 'orange')
    expect(second).toHaveAttribute('data-color', 'blue')
    expect(second).toHaveAccessibleName(/10:15 AM/)
    expect(region().getByText('Early Round')).toBeInTheDocument()
    expect(region().getByText('Another Round')).toBeInTheDocument()
  })
  it('navigates in Week and returns to Today', () => {
    setup()
    nav('Next')
    expect(period()).toHaveTextContent('21 Dec 2026 – 27 Dec 2026')
    expect(region().getByText('Outside Week')).toBeInTheDocument()
    expect(region().queryByText('HR Round')).not.toBeInTheDocument()
    nav('Previous')
    expect(period()).toHaveTextContent('14 Dec 2026 – 20 Dec 2026')
    nav('Previous')
    nav('Today')
    expect(period()).toHaveTextContent('14 Dec 2026 – 20 Dec 2026')
  })
  it('navigates in Day view and invokes Add/Edit with correct date, time or record', () => {
    const { onAdd, onEdit } = setup()
    view('day')
    expect(period()).toHaveTextContent('Thursday, 17 December 2026')
    expect(region().getAllByRole('button', { name: /^Add interview on / })).toHaveLength(48)
    fireEvent.click(region().getByRole('button', { name: 'Add interview on 2026-12-17 at 14:00' }))
    expect(onAdd).toHaveBeenCalledWith({ interviewDate: '2026-12-17', interviewTime: '14:00' })
    fireEvent.click(region().getByRole('button', { name: /^Edit Technical Round/ }))
    expect(onEdit).toHaveBeenCalledWith(RECORDS[1])
    nav('Next')
    expect(period()).toHaveTextContent('Friday, 18 December 2026')
    expect(region().queryAllByRole('button', { name: /^Edit / })).toHaveLength(0)
    nav('Previous')
    expect(period()).toHaveTextContent('Thursday, 17 December 2026')
  })
  it('shows every event in Month view, supports navigation and day drilldown', () => {
    setup()
    view('month')
    expect(period()).toHaveTextContent('December 2026')
    expect(region().getAllByRole('button', { name: /^Edit / })).toHaveLength(5)
    nav('Next')
    expect(period()).toHaveTextContent('January 2027')
    expect(region().queryAllByRole('button', { name: /^Edit / })).toHaveLength(0)
    nav('Previous')
    fireEvent.click(region().getByRole('button', { name: 'Open day 2026-12-17' }))
    expect(region().getByRole('combobox')).toHaveValue('day')
    expect(period()).toHaveTextContent('Thursday, 17 December 2026')
  })
  it('shows 12 months and event counts in Year, and drills down to the corresponding day', () => {
    setup()
    view('year')
    expect(period()).toHaveTextContent('2026')
    expect(region().getAllByRole('heading', { level: 3 })).toHaveLength(12)
    expect(region().getByRole('button', { name: 'Open day 2026-12-17, 4 interviews' })).toBeInTheDocument()
    nav('Next')
    expect(period()).toHaveTextContent('2027')
    nav('Today')
    fireEvent.click(region().getByRole('button', { name: 'Open day 2026-12-25, 1 interview' }))
    expect(region().getByRole('combobox')).toHaveValue('day')
    expect(region().getByText('Outside Week')).toBeInTheDocument()
  })
  it('shows every distinct calendar color per year date without replacing the interview count', () => {
    const extra = { ...RECORDS[0], id: 6, round: 'Second Orange Round' }
    setup({ records: [...RECORDS, extra] })
    view('year')
    const date = region().getByRole('button', { name: 'Open day 2026-12-17, 5 interviews' })
    expect(date.querySelector('.interview-calendar-year-count')).toHaveTextContent('5')
    expect([...date.querySelectorAll('.interview-calendar-year-dot')].map(dot => dot.dataset.color).sort())
      .toEqual(['blue', 'green', 'orange', 'purple'])
    expect(date).toHaveAccessibleDescription(/Calendar colors:.*Blue/)
    const empty = region().getByRole('button', { name: 'Open day 2026-12-18, 0 interviews' })
    expect(empty.querySelector('.interview-calendar-year-colors')).toBeNull()
    fireEvent.click(date)
    expect(region().getByRole('combobox')).toHaveValue('day')
    expect(region().getByText('Second Orange Round')).toBeInTheDocument()
  })
  it('updates calendar without losing navigation state and keeps blocked slots unavailable', () => {
    const { update, onAdd } = setup()
    view('day')
    update({ records: [] })
    expect(region().getByRole('combobox')).toHaveValue('day')
    expect(region().queryAllByRole('button', { name: /^Edit / })).toHaveLength(0)
    const occupied = region().getByRole('button', { name: 'Add interview on 2026-12-17 at 10:00' })
    expect(occupied).toBeDisabled()
    fireEvent.click(occupied)
    expect(onAdd).not.toHaveBeenCalled()
    expect(region().getByRole('button', { name: 'Add interview on 2026-12-17 at 07:00' })).toBeDisabled()
    expect(region().getByRole('button', { name: 'Add interview on 2026-12-17 at 10:30' })).toBeEnabled()
  })
  it('does not permit slot creation when there are no applications', () => {
    setup({ canAdd: false, applications: [] })
    expect(region().getByRole('button', { name: 'Add interview on 2026-12-17 at 14:00' })).toBeDisabled()
  })
})
