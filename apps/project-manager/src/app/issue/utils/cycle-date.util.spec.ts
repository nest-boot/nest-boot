import { addCycleDays } from './add-cycle-days.util.js';
import { cycleDate } from './cycle-date.util.js';

describe('Cycle calendar dates', () => {
  it.each([
    ['Pacific/Kiritimati', '2026-03-09'],
    ['America/Los_Angeles', '2026-03-08'],
    ['UTC', '2026-03-08'],
  ])('uses local calendar days in %s', (zone, day) => {
    expect(
      cycleDate(zone, new Date('2026-03-08T12:00:00Z')).format('YYYY-MM-DD'),
    ).toBe(day);
  });

  it('resolves each local boundary independently across the spring DST change', () => {
    expect(cycleDate('America/Los_Angeles', '2026-03-08').toISOString()).toBe(
      '2026-03-08T08:00:00.000Z',
    );
    expect(cycleDate('America/Los_Angeles', '2026-03-15').toISOString()).toBe(
      '2026-03-15T07:00:00.000Z',
    );
  });

  it.each([
    ['2024-02-23', 6, '2024-02-29'],
    ['2026-03-08', 7, '2026-03-15'],
    ['2026-12-31', 1, '2027-01-01'],
  ])('counts days from %s without timezone drift', (day, days, expected) => {
    expect(addCycleDays(day, days)).toBe(expected);
  });
});
