import { beforeEach, describe, expect, it } from 'vitest'
import {
  addNotification,
  buildNotificationScope,
  clearNotifications,
  countUnreadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_LIMIT,
  NOTIFICATION_MAX_AGE_DAYS,
  readNotifications,
  resetNotificationCache,
} from '../notifications/notificationStore'

const SCOPE = buildNotificationScope(1, 'test@example.com')
const OTHER = buildNotificationScope(2, 'other@example.com')
const NOW = Date.parse('2026-12-28T09:00:00+07:00')
const DAY = 86_400_000

const entry = (id, over = {}) => ({
  id,
  kind: 'reminder',
  title: 'Interview reminder',
  body: 'Technical Interview starts in 5 minutes.',
  ...over,
})

beforeEach(() => {
  localStorage.clear()
  resetNotificationCache()
})

describe('notification scope', () => {
  it('keys one list per account and refuses an incomplete identity', () => {
    expect(SCOPE).not.toBe(OTHER)
    expect(buildNotificationScope(null, 'test@example.com')).toBeNull()
    expect(buildNotificationScope(1, '   ')).toBeNull()
  })

  it('keeps two accounts on one browser apart', () => {
    addNotification(SCOPE, entry('a'), NOW)
    addNotification(OTHER, entry('b'), NOW)
    expect(readNotifications(SCOPE).map(item => item.id)).toEqual(['a'])
    expect(readNotifications(OTHER).map(item => item.id)).toEqual(['b'])
  })
})

describe('duplicate prevention', () => {
  it('stores an id once however often it is offered', () => {
    expect(addNotification(SCOPE, entry('a'), NOW)).toBe(true)
    expect(addNotification(SCOPE, entry('a'), NOW + 60_000)).toBe(false)
    expect(addNotification(SCOPE, entry('a'), NOW + 10 * DAY)).toBe(false)
    expect(readNotifications(SCOPE)).toHaveLength(1)
  })

  it('survives a reload, so a poll in a new session adds nothing either', () => {
    addNotification(SCOPE, entry('a'), NOW)
    resetNotificationCache()
    expect(addNotification(SCOPE, entry('a'), NOW)).toBe(false)
    expect(readNotifications(SCOPE)).toHaveLength(1)
  })

  it('accepts a different id for the same record', () => {
    addNotification(SCOPE, entry('follow-up-1-before'), NOW)
    expect(addNotification(SCOPE, entry('follow-up-1-overdue'), NOW)).toBe(true)
    expect(readNotifications(SCOPE)).toHaveLength(2)
  })

  it('refuses an entry that is not a notification', () => {
    expect(addNotification(SCOPE, { id: '', title: 'x', body: 'y' }, NOW)).toBe(false)
    expect(addNotification(SCOPE, { id: 'a', title: 'x' }, NOW)).toBe(false)
    expect(addNotification(null, entry('a'), NOW)).toBe(false)
    expect(readNotifications(SCOPE)).toHaveLength(0)
  })
})

describe('read state', () => {
  it('counts what has not been read and clears it in one go', () => {
    addNotification(SCOPE, entry('a'), NOW)
    addNotification(SCOPE, entry('b'), NOW + 1000)
    expect(countUnreadNotifications(readNotifications(SCOPE))).toBe(2)

    markAllNotificationsRead(SCOPE)
    expect(countUnreadNotifications(readNotifications(SCOPE))).toBe(0)
  })

  it('marks one entry without touching the rest', () => {
    addNotification(SCOPE, entry('a'), NOW)
    addNotification(SCOPE, entry('b'), NOW + 1000)
    markNotificationRead(SCOPE, 'a')
    const items = readNotifications(SCOPE)
    expect(items.find(item => item.id === 'a').read).toBe(true)
    expect(items.find(item => item.id === 'b').read).toBe(false)
  })

  it('keeps the read state across a reload', () => {
    addNotification(SCOPE, entry('a'), NOW)
    markAllNotificationsRead(SCOPE)
    resetNotificationCache()
    expect(countUnreadNotifications(readNotifications(SCOPE))).toBe(0)
  })
})

describe('the stored list stays small', () => {
  it('keeps the newest entries only', () => {
    for (let index = 0; index < NOTIFICATION_LIMIT + 5; index += 1) {
      addNotification(SCOPE, entry(`id-${index}`), NOW + index * 1000)
    }
    const items = readNotifications(SCOPE)
    expect(items).toHaveLength(NOTIFICATION_LIMIT)
    expect(items[0].id).toBe(`id-${NOTIFICATION_LIMIT + 4}`)
  })

  it('newest first', () => {
    addNotification(SCOPE, entry('older'), NOW)
    addNotification(SCOPE, entry('newer'), NOW + 1000)
    expect(readNotifications(SCOPE).map(item => item.id)).toEqual(['newer', 'older'])
  })

  it('drops an entry older than the retention window', () => {
    addNotification(SCOPE, entry('stale'), NOW - (NOTIFICATION_MAX_AGE_DAYS + 1) * DAY)
    resetNotificationCache()
    expect(readNotifications(SCOPE, NOW)).toHaveLength(0)
  })

  it('tolerates unreadable storage', () => {
    localStorage.setItem('careerdock.notifications.' + SCOPE, 'not json')
    resetNotificationCache()
    expect(readNotifications(SCOPE)).toEqual([])
  })
})

describe('clearing', () => {
  it('empties one account only', () => {
    addNotification(SCOPE, entry('a'), NOW)
    addNotification(OTHER, entry('b'), NOW)
    clearNotifications(SCOPE)
    expect(readNotifications(SCOPE)).toHaveLength(0)
    expect(readNotifications(OTHER)).toHaveLength(1)
  })
})
