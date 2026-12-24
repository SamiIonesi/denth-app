import { localToUtc, parseTime, weekdayOfDate } from '../common/time.util';
import { SlotsService } from './slots.service';

/** A far-future date so "slots in the past" never interferes. */
const DATE = '2099-06-02';
const TZ = 'Europe/Bucharest';

function fakeDb(overrides: {
  availability?: { startTime: string; endTime: string }[];
  clinic?: { openTime: string; closeTime: string }[];
  timeOff?: number;
  busy?: { start: Date; minutes: number }[];
}) {
  const weekday = weekdayOfDate(DATE);
  return {
    doctor: {
      findUnique: () => Promise.resolve({ active: true, clinicId: 1 }),
    },
    doctorAvailability: {
      findMany: () =>
        Promise.resolve(
          (overrides.availability ?? []).map((a) => ({
            weekday,
            startTime: parseTime(a.startTime),
            endTime: parseTime(a.endTime),
          })),
        ),
    },
    doctorTimeOff: { count: () => Promise.resolve(overrides.timeOff ?? 0) },
    clinicSchedule: {
      findMany: () =>
        Promise.resolve(
          (overrides.clinic ?? []).map((c) => ({
            weekday,
            openTime: parseTime(c.openTime),
            closeTime: parseTime(c.closeTime),
          })),
        ),
    },
    appointment: {
      findMany: () =>
        Promise.resolve(
          (overrides.busy ?? []).map((b) => ({
            dateTime: b.start,
            clinicMedicalService: {
              medicalService: { estimatedDurationMin: b.minutes },
            },
          })),
        ),
    },
  };
}

const hhmm = (d: Date) => {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return f.format(d);
};

describe('SlotsService.computeSlots', () => {
  const service = new SlotsService(undefined as never);

  it('generates slots inside the working window', async () => {
    const db = fakeDb({
      availability: [{ startTime: '09:00', endTime: '11:00' }],
    });
    const slots = await service.computeSlots(1, DATE, 30, db as never);
    expect(slots.map(hhmm)).toEqual(['09:00', '09:30', '10:00', '10:30']);
  });

  it('removes slots overlapping an existing appointment', async () => {
    const db = fakeDb({
      availability: [{ startTime: '09:00', endTime: '12:00' }],
      busy: [{ start: localToUtc(DATE, 10 * 60, TZ), minutes: 60 }],
    });
    const slots = await service.computeSlots(1, DATE, 30, db as never);
    expect(slots.map(hhmm)).toEqual(['09:00', '09:30', '11:00', '11:30']);
  });

  it('a longer service must fit before the next appointment', async () => {
    const db = fakeDb({
      availability: [{ startTime: '09:00', endTime: '11:00' }],
      busy: [{ start: localToUtc(DATE, 10 * 60, TZ), minutes: 30 }],
    });
    const slots = await service.computeSlots(1, DATE, 60, db as never);
    // 09:00-10:00 ends exactly when the busy block starts; 09:30-10:30 clashes.
    expect(slots.map(hhmm)).toEqual(['09:00']);
  });

  it('limits slots to the clinic opening hours', async () => {
    const db = fakeDb({
      availability: [{ startTime: '08:00', endTime: '12:00' }],
      clinic: [{ openTime: '10:00', closeTime: '11:00' }],
    });
    const slots = await service.computeSlots(1, DATE, 30, db as never);
    expect(slots.map(hhmm)).toEqual(['10:00', '10:30']);
  });

  it('returns nothing during time off or without availability', async () => {
    const off = fakeDb({
      availability: [{ startTime: '09:00', endTime: '11:00' }],
      timeOff: 1,
    });
    expect(await service.computeSlots(1, DATE, 30, off as never)).toEqual([]);
    const none = fakeDb({ availability: [] });
    expect(await service.computeSlots(1, DATE, 30, none as never)).toEqual([]);
  });
});
