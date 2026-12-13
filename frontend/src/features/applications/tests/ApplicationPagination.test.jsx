import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ApplicationPagination from '../components/ApplicationPagination'
import { paginateApplications } from '../utils/applicationFilters'

afterEach(cleanup)

function open(total, page = 1) {
  const onPageChange = vi.fn()
  const records = Array.from({ length: total }, (_, id) => ({ id }))
  render(<ApplicationPagination pagination={paginateApplications(records, page)} onPageChange={onPageChange} />)
  return onPageChange
}

test('hides navigation for one page', () => {
  open(5)
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(screen.getByText(/Showing 1.*5 of 5 applications/)).toBeInTheDocument()
})

test('shows zero records for empty data', () => {
  open(0)
  expect(screen.getByText(/Showing 0.*0 of 0 applications/)).toBeInTheDocument()
})

test('disables previous on the first page', () => {
  open(12)
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
})

test('disables next on the last page', () => {
  open(12, 3)
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  expect(screen.getByText(/Showing 11.*12 of 12 applications/)).toBeInTheDocument()
})

test.each([['Previous page', 1], ['Next page', 3], ['Page 3', 3]])('navigates using %s', (name, expected) => {
  const change = open(12, 2)
  fireEvent.click(screen.getByRole('button', { name }))
  expect(change).toHaveBeenCalledExactlyOnceWith(expected)
})

test('marks the current page and limits visible page numbers', () => {
  open(50, 6)
  expect(screen.getByRole('button', { name: 'Page 6' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getAllByRole('button', { name: /^Page \d+$/ })).toHaveLength(5)
})
