import { ACTIVE_STATUSES, DEFAULT_INACTIVITY_THRESHOLD_DAYS } from '../constants';
// The bounds live with the stored preference, which owns them: a threshold is
// only trusted inside them, and anything else reads as the default.
import { normalizeInactivityThreshold } from '../../../shared/settings/inactivityThreshold';

export { normalizeInactivityThreshold };

// Inactivity detection for the Kanban board (PRD module 8).
//
// The clock starts at the last recorded status change and falls back to the
// applied date, which is exactly how the contract says to read a null
// statusUpdatedAt: "null = no change since creation (or saved before this field
// existed). The Awaiting filter and inactivity alerts then count from
// appliedDate." Job search insights count the same way, so the board and the
// Awaiting readout can never disagree.
//
// The PRD fixes the calendar at GMT+7 rather than the browser's own zone.
// Each feature keeps its own copy of that conversion, because features must not
// import one another; this is the applications copy.
const OFFSET_MINUTES = 7 * 60;
const DAY = 86_400_000;

const ACTIVE = new Set(ACTIVE_STATUSES);

// Date.parse rolls an impossible day forward - it reads 2026-02-30 as 2 March -
// so the only safe check is that the parsed instant writes the same date back.
export const isApplicationDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
};

// Today in GMT+7: shift the instant, then read the UTC date off the shifted value.
export function applicationToday(now = Date.now()) {
  if (!Number.isFinite(now)) return null;
  const shifted = new Date(now + OFFSET_MINUTES * 60_000);
  if (!Number.isFinite(shifted.getTime())) return null;
  const date = shifted.toISOString().slice(0, 10);
  return isApplicationDate(date) ? date : null;
}

// The day the inactivity clock counts from, as a GMT+7 calendar date.
export function applicationActivityDate(application) {
  const stamp = application?.statusUpdatedAt;
  if (typeof stamp === 'string' && stamp.trim()) {
    const parsed = Date.parse(stamp);
    if (Number.isFinite(parsed)) {
      const date = new Date(parsed + OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
      if (isApplicationDate(date)) return date;
    }
  }
  return isApplicationDate(application?.appliedDate) ? application.appliedDate : null;
}

// Whole days since that day, never negative: a date in the future is "today",
// not a head start, so a mistyped applied date cannot hide a stale card.
export function applicationInactiveDays(application, today = applicationToday()) {
  const since = applicationActivityDate(application);
  if (since === null || !isApplicationDate(today)) return null;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / DAY);
  return Math.max(0, days);
}

// "Awaiting" is a review verdict, not a status: it never changes the record,
// and an application leaves the set the moment its status moves.
export function isApplicationAwaiting(
  application,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  today = applicationToday(),
) {
  if (!ACTIVE.has(application?.status)) return false;
  const days = applicationInactiveDays(application, today);
  return days !== null && days >= normalizeInactivityThreshold(thresholdDays);
}

// Longest wait first: the board shows the card that has been ignored most.
export function awaitingApplications(
  records,
  thresholdDays = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
  today = applicationToday(),
) {
  return (Array.isArray(records) ? records : [])
    .filter((record) => isApplicationAwaiting(record, thresholdDays, today))
    .sort(
      (a, b) =>
        applicationInactiveDays(b, today) - applicationInactiveDays(a, today) ||
        String(a.id).localeCompare(String(b.id)),
    );
}

const dayText = (days) => `${days} ${days === 1 ? 'day' : 'days'}`;

// The warning the board card and the notification centre both read from, so
// the two never word the same fact differently.
export function formatInactivityWarning(application, today = applicationToday()) {
  const days = applicationInactiveDays(application, today);
  if (days === null) return null;

  return {
    days,
    tag: `Awaiting update · ${days}d`,
    title: 'Awaiting application update',
    body: `${application.jobTitle} at ${application.companyName} has no recorded status change for ${dayText(days)}.`,
    meta: `${dayText(days)} without an update`,
  };
}

// One alert per application per stale period. Keying on the day the clock
// counts from means a status change retires the old alert and a later stall
// raises a new one, while repeated polling raises nothing.
const inactivityNotificationId = (application) =>
  `application-${application.id}-awaiting-${applicationActivityDate(application)}`;

export function inactivityNotification(application, today = applicationToday()) {
  const warning = formatInactivityWarning(application, today);
  if (warning === null) return null;

  return {
    id: inactivityNotificationId(application),
    kind: 'warning',
    // The bell shows the longest wait first, not the one found last
    // (BR-NT-07). Every alert of one check shares a createdAt, so the day
    // count is what breaks the tie.
    sortKey: warning.days,
    title: warning.title,
    body: warning.body,
    meta: warning.meta,
    target: { kind: 'application', id: application.id },
  };
}

// Which stored alerts this producer owns, so it can take back the ones it
// would no longer raise (see retainNotifications). Matching the id's shape is
// enough: no other producer writes an id that looks like this.
export function isInactivityNotification(item) {
  return typeof item?.id === 'string'
    && /^application-.+-awaiting-\d{4}-\d{2}-\d{2}$/.test(item.id);
}
