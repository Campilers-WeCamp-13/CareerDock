import { afterEach, beforeEach, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import NotificationCenter from '../notifications/NotificationCenter'
import {
  addNotification,
  buildNotificationScope,
  resetNotificationCache,
} from '../notifications/notificationStore'

const SCOPE = buildNotificationScope(1, 'test@example.com')
const NOW = Date.parse('2026-12-28T09:00:00+07:00')

const reminder = (over = {}) => ({
  id: 'interview-1',
  kind: 'reminder',
  title: 'Interview reminder',
  body: 'Technical Interview starts in 5 minutes.',
  meta: '28 Dec 2026 at 10:00',
  target: { kind: 'interview', id: 7 },
  ...over,
})

const warning = (over = {}) => reminder({
  id: 'application-2-awaiting-2026-12-01',
  kind: 'warning',
  title: 'Awaiting application update',
  body: 'Junior Business Analyst at Acme Vietnam has no recorded status change for 27 days.',
  meta: '27 days without an update',
  target: { kind: 'application', id: 2 },
  ...over,
})

beforeEach(() => {
  localStorage.clear()
  resetNotificationCache()
})

afterEach(cleanup)

function open(scope = SCOPE) {
  // The bell sits in the layout, outside the routed area, so it survives the
  // navigation that opening an alert performs.
  render(
    <MemoryRouter initialEntries={['/board']}>
      <NotificationCenter scope={scope} />
      <Routes>
        <Route path="/board" element={<h1>Kanban board</h1>} />
        <Route path="/interviews/:id" element={<h1>Interview detail</h1>} />
        <Route path="/applications/:id" element={<h1>Application detail</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

const bell = () => screen.getByRole('button', { name: /^Notifications/ })
const panel = () => within(screen.getByRole('region', { name: 'Notifications' }))

test('shows no indicator and an empty panel when nothing has arrived', () => {
  open()
  expect(bell()).toHaveAccessibleName('Notifications')
  fireEvent.click(bell())
  expect(panel().getByText('You are all caught up.')).toBeInTheDocument()
})

test('the indicator counts the unread alerts and names them for a screen reader', () => {
  addNotification(SCOPE, reminder(), NOW)
  addNotification(SCOPE, warning(), NOW + 1000)
  open()

  expect(bell()).toHaveAccessibleName('Notifications, 2 unread')
  expect(within(bell()).getByText('2')).toBeInTheDocument()
})

test('the indicator updates the moment a new alert is recorded', () => {
  open()
  expect(bell()).toHaveAccessibleName('Notifications')

  act(() => { addNotification(SCOPE, reminder(), NOW) })
  expect(bell()).toHaveAccessibleName('Notifications, 1 unread')

  // The same alert again changes nothing: the store keeps one entry per id.
  act(() => { addNotification(SCOPE, reminder(), NOW + 60_000) })
  expect(bell()).toHaveAccessibleName('Notifications, 1 unread')
})

test('lists the newest alert first and marks which are unread', () => {
  addNotification(SCOPE, reminder(), NOW)
  addNotification(SCOPE, warning(), NOW + 1000)
  open()
  fireEvent.click(bell())

  const items = screen.getAllByRole('article')
  expect(items[0]).toHaveAccessibleName('Awaiting application update')
  expect(items[1]).toHaveAccessibleName('Interview reminder')
  expect(items.every(item => item.getAttribute('data-unread') === 'true')).toBe(true)
  expect(panel().getByText('27 days without an update')).toBeInTheDocument()
})

test('marking all as read clears the indicator and disables the control', () => {
  addNotification(SCOPE, reminder(), NOW)
  open()
  fireEvent.click(bell())

  const markAll = panel().getByRole('button', { name: 'Mark all as read' })
  expect(markAll).toBeEnabled()
  fireEvent.click(markAll)

  expect(bell()).toHaveAccessibleName('Notifications')
  expect(screen.queryByText('1')).not.toBeInTheDocument()
  expect(panel().getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  expect(screen.getByRole('article')).not.toHaveAttribute('data-unread')
})

test('opening an alert takes you to its record and reads it', () => {
  addNotification(SCOPE, reminder(), NOW)
  open()
  fireEvent.click(bell())
  fireEvent.click(panel().getByRole('button', { name: 'View details' }))

  expect(screen.getByRole('heading', { name: 'Interview detail' })).toBeInTheDocument()
  expect(bell()).toHaveAccessibleName('Notifications')
})

test('an alert with no target offers no link', () => {
  addNotification(SCOPE, reminder({ target: null }), NOW)
  open()
  fireEvent.click(bell())
  expect(panel().queryByRole('button', { name: 'View details' })).not.toBeInTheDocument()
})

test('Escape closes the panel and returns focus to the bell', () => {
  open()
  fireEvent.click(bell())
  expect(screen.getByRole('region', { name: 'Notifications' })).toBeInTheDocument()

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
  expect(bell()).toHaveFocus()
})

test('a click outside closes the panel', () => {
  open()
  fireEvent.click(bell())
  fireEvent.mouseDown(document.body)
  expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
})

test('a signed-out workspace has an empty bell, not another account\u2019s alerts', () => {
  addNotification(SCOPE, reminder(), NOW)
  open(null)
  expect(bell()).toHaveAccessibleName('Notifications')
  fireEvent.click(bell())
  expect(panel().getByText('You are all caught up.')).toBeInTheDocument()
})
