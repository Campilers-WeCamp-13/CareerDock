import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import FollowUpTaskList from '../components/FollowUpTaskList'
import OverdueFollowUps from '../components/OverdueFollowUps'
import { DEFAULT_FOLLOW_UP_FILTERS } from '../utils/followUpFilters'

const NOW = Date.parse('2026-12-20T09:00:00+07:00')
const applications = [{ id: 1, companyName: 'Nova Tech', jobTitle: 'Backend Intern' }]

const RECORD = {
  id: 1, applicationId: 1, title: 'Send thank-you email',
  description: '', dueDate: '2026-12-20', status: 'PENDING',
}

function renderList(records, handlers = {}) {
  render(
    <MemoryRouter>
      <FollowUpTaskList
        records={records}
        applications={applications}
        filters={DEFAULT_FOLLOW_UP_FILTERS}
        now={NOW}
        busyId={handlers.busyId ?? null}
        onFiltersChange={handlers.onFiltersChange ?? vi.fn()}
        onEdit={handlers.onEdit ?? vi.fn()}
        onDelete={handlers.onDelete ?? vi.fn()}
        onToggleComplete={handlers.onToggleComplete ?? vi.fn()}
      />
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('follow-up task list', () => {
  it('groups tasks under their due date and marks today', () => {
    renderList([RECORD, { ...RECORD, id: 2, title: 'Chase referral', dueDate: '2026-12-22' }])
    const groups = screen.getAllByRole('region').filter(region =>
      region.getAttribute('aria-label')?.includes('2026'))
    expect(groups).toHaveLength(2)
    expect(groups[0].getAttribute('aria-label')).toMatch(/^Today/)
  })

  it('shows the due description and the linked application', () => {
    renderList([RECORD])
    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Due today')).toBeInTheDocument()
    expect(within(item).getByText('Nova Tech — Backend Intern')).toBeInTheDocument()
  })

  // CDK-99: a task finished last week kept telling the reader to act on it,
  // while the row's own styling already said it was done.
  it('does not tell a completed task it is overdue', () => {
    const done = { ...RECORD, dueDate: '2026-12-15', status: 'COMPLETED' }
    renderList([done])

    const item = screen.getByRole('listitem')
    expect(within(item).queryByText(/Overdue/)).not.toBeInTheDocument()
    expect(within(item).getByText('Due 5 days ago')).toBeInTheDocument()
    expect(item).not.toHaveAttribute('data-overdue')
  })

  it('still says overdue while the task is pending', () => {
    renderList([{ ...RECORD, dueDate: '2026-12-15' }])

    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Overdue by 5 days')).toBeInTheDocument()
    expect(item).toHaveAttribute('data-overdue')
  })

  it('links each task to its detail page', () => {
    renderList([RECORD])
    expect(screen.getByRole('link', { name: /Send thank-you email/ }))
      .toHaveAttribute('href', '/follow-ups/1')
  })

  it('flags an overdue task but not one due today', () => {
    renderList([RECORD, { ...RECORD, id: 2, dueDate: '2026-12-18' }])
    // Groups are ordered by due date, so the overdue 18 Dec task comes first.
    const [overdue, today] = screen.getAllByRole('listitem')
    expect(overdue).toHaveAttribute('data-overdue', 'true')
    expect(today).not.toHaveAttribute('data-overdue')
  })

  it('offers an empty state when nothing matches', () => {
    renderList([])
    expect(screen.getByText('No follow-up tasks')).toBeInTheDocument()
  })

  it('completes, edits and deletes a task', async () => {
    const onToggleComplete = vi.fn()
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    renderList([RECORD], { onToggleComplete, onEdit, onDelete })

    await userEvent.click(screen.getByRole('button', { name: 'Complete Send thank-you email' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit Send thank-you email' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete Send thank-you email' }))

    expect(onToggleComplete).toHaveBeenCalledWith(RECORD)
    expect(onEdit).toHaveBeenCalledWith(RECORD)
    expect(onDelete).toHaveBeenCalledWith(RECORD)
  })

  it('offers to reopen a completed task instead of completing it again', () => {
    renderList([{ ...RECORD, status: 'COMPLETED' }])
    expect(screen.getByRole('button', { name: 'Reopen Send thank-you email' })).toBeInTheDocument()
  })

  it('disables the actions of the task currently being saved', () => {
    renderList([RECORD], { busyId: 1 })
    expect(screen.getByRole('button', { name: 'Complete Send thank-you email' })).toBeDisabled()
  })
})

describe('needs attention', () => {
  function renderOverdue(records) {
    render(
      <MemoryRouter>
        <OverdueFollowUps
          records={records}
          applications={applications}
          now={NOW}
          busyId={null}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onToggleComplete={vi.fn()}
        />
      </MemoryRouter>,
    )
  }

  it('renders nothing when no task is overdue', () => {
    const { container } = render(
      <MemoryRouter>
        <OverdueFollowUps
          records={[RECORD]}
          applications={applications}
          now={NOW}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onToggleComplete={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('lists only pending tasks whose due date has passed', () => {
    renderOverdue([
      { ...RECORD, id: 2, dueDate: '2026-12-18' },
      { ...RECORD, id: 3, dueDate: '2026-12-17', status: 'COMPLETED' },
      RECORD,
    ])
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText(/1 overdue task is still pending/)).toBeInTheDocument()
  })
})
