import { test, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ApplicationFilterBar from '../components/ApplicationFilterBar'
import { INITIAL_FILTERS } from '../utils/applicationFilters'

afterEach(cleanup)

function open(filters = {}, errors = {}) {
  const onChange = vi.fn()
  const onReset = vi.fn()
  render(<ApplicationFilterBar filters={{ ...INITIAL_FILTERS, ...filters }} errors={errors} onChange={onChange} onReset={onReset} />)
  return { onChange, onReset }
}

test('renders all filter controls', () => {
  open()
  expect(screen.getByLabelText('Search')).toHaveAttribute('maxlength', '100')
  expect(screen.getByLabelText('Status')).toHaveValue('')
  expect(screen.getByLabelText('Platform')).toHaveValue('')
  expect(screen.getByLabelText('Applied from')).toHaveValue('')
  expect(screen.getByLabelText('Applied to')).toHaveValue('')
  // 5 statuses and 4 platforms, each list behind its own "All ..." option.
  expect(screen.getAllByRole('option')).toHaveLength(11)
})

test.each([
  ['Search', 'keyword', 'Acme'],
  ['Status', 'status', 'INTERVIEW'],
  ['Platform', 'platform', 'ITVIEC'],
  ['Applied from', 'appliedFrom', '2026-12-01'],
  ['Applied to', 'appliedTo', '2026-12-10'],
])('reports changes to %s', (label, field, value) => {
  const { onChange } = open()
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith(field, value)
})

test.each([
  ['Search', 'keyword', 'Keyword error'],
  ['Applied from', 'appliedFrom', 'Start date error'],
  ['Applied to', 'appliedTo', 'Date error'],
])('displays validation for %s', (label, field, message) => {
  open({}, { [field]: message })
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
})

test('hides reset when filters are empty', () => {
  open()
  expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()
})

test('calls reset for active filters', () => {
  const { onReset } = open({ status: 'OFFER' })
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(onReset).toHaveBeenCalledTimes(1)
})

test('allows resetting whitespace input', () => {
  open({ keyword: '   ' })
  expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument()
})
