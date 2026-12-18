import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const {
  VIETNAM_TIMEZONE,
  getTodayInVietnam,
  isValidDateFormat,
  parseCalendarDate,
  formatDateOnly,
  isFollowUpOverdue,
} = require('./date');

describe('date utils (Asia/Ho_Chi_Minh)', () => {
  it('uses Asia/Ho_Chi_Minh timezone and handles UTC+7 day boundary', () => {
    expect(VIETNAM_TIMEZONE).toBe('Asia/Ho_Chi_Minh');

    // 2026-12-17T18:30:00Z is 2026-12-18 01:30:00 in Asia/Ho_Chi_Minh
    const utcEvening = new Date('2026-12-17T18:30:00.000Z');
    expect(getTodayInVietnam(utcEvening)).toBe('2026-12-18');

    // 2026-12-17T16:59:59Z is 2026-12-17 23:59:59 in Asia/Ho_Chi_Minh
    const justBeforeMidnightVN = new Date('2026-12-17T16:59:59.000Z');
    expect(getTodayInVietnam(justBeforeMidnightVN)).toBe('2026-12-17');
  });

  it('validates YYYY-MM-DD format and calendar dates', () => {
    expect(isValidDateFormat('2026-12-18')).toBe(true);
    expect(isValidDateFormat('18-12-2026')).toBe(false);
    expect(isValidDateFormat(12345)).toBe(false);

    expect(parseCalendarDate('2026-12-18')?.toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(parseCalendarDate('2024-02-29')?.toISOString()).toBe('2024-02-29T00:00:00.000Z');
    expect(parseCalendarDate('2026-02-29')).toBeNull();
    expect(parseCalendarDate('2026-02-30')).toBeNull();
    expect(parseCalendarDate('2026-13-01')).toBeNull();
    expect(parseCalendarDate('0000-01-01')).toBeNull();
  });

  it('formats Date and string to YYYY-MM-DD', () => {
    expect(formatDateOnly(new Date('2026-12-18T00:00:00.000Z'))).toBe('2026-12-18');
    expect(formatDateOnly('2026-12-18')).toBe('2026-12-18');
    expect(formatDateOnly(null)).toBeNull();
  });

  it('calculates overdue only for PENDING tasks due before today', () => {
    const today = '2026-12-18';
    expect(isFollowUpOverdue('PENDING', '2026-12-17', today)).toBe(true);
    expect(isFollowUpOverdue('PENDING', '2026-12-18', today)).toBe(false);
    expect(isFollowUpOverdue('PENDING', '2026-12-19', today)).toBe(false);
    expect(isFollowUpOverdue('COMPLETED', '2026-12-17', today)).toBe(false);
    expect(isFollowUpOverdue('CANCELLED', '2026-12-17', today)).toBe(false);
  });
});
