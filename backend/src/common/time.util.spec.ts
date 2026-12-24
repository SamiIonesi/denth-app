import {
  addDays,
  localToUtc,
  utcToLocal,
  weekdayOfDate,
  minutesToHHmm,
} from './time.util';

describe('time.util', () => {
  const TZ = 'Europe/Bucharest';

  it('converts winter local time (UTC+2) to UTC', () => {
    expect(localToUtc('2027-01-12', 9 * 60, TZ).toISOString()).toBe(
      '2027-01-12T07:00:00.000Z',
    );
  });

  it('converts summer local time (UTC+3) to UTC', () => {
    expect(localToUtc('2027-07-12', 9 * 60, TZ).toISOString()).toBe(
      '2027-07-12T06:00:00.000Z',
    );
  });

  it('handles the spring DST change day (clocks go forward)', () => {
    // 2027-03-28: local 12:00 is already summer time (UTC+3)
    expect(localToUtc('2027-03-28', 12 * 60, TZ).toISOString()).toBe(
      '2027-03-28T09:00:00.000Z',
    );
  });

  it('round-trips UTC -> local -> UTC', () => {
    const utc = new Date('2027-10-30T05:30:00.000Z');
    const local = utcToLocal(utc, TZ);
    expect(localToUtc(local.dateStr, local.minutes, TZ).toISOString()).toBe(
      utc.toISOString(),
    );
  });

  it('knows the weekday of a calendar date', () => {
    expect(weekdayOfDate('2027-01-12')).toBe('TUESDAY');
    expect(weekdayOfDate('2027-01-17')).toBe('SUNDAY');
  });

  it('adds days across month boundaries', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
  });

  it('formats minutes as HH:mm', () => {
    expect(minutesToHHmm(9 * 60 + 5)).toBe('09:05');
  });
});
