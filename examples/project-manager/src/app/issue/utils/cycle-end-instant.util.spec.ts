import * as fc from 'fast-check';

import { cycleEndInstant } from './cycle-end-instant.util.js';

const boundaries = [
  ['America/Los_Angeles', '2026-03-08', '2026-03-09T07:00:00Z'],
  ['America/Los_Angeles', '2026-11-01', '2026-11-02T08:00:00Z'],
  ['Pacific/Kiritimati', '2026-12-31', '2026-12-31T10:00:00Z'],
  ['Asia/Kathmandu', '2024-02-29', '2024-02-29T18:15:00Z'],
] as const;

it.each(boundaries)(
  'ends at the next local midnight in %s on %s',
  (timezone, endDate, end) => {
    expect(
      cycleEndInstant({ endDate, closedAt: null }, timezone).getTime(),
    ).toBe(Date.parse(end));
  },
);

it('caps an early or delayed close at the scheduled midnight', async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom(...boundaries),
      fc.integer({ min: -86400000, max: 86400000 }),
      ([timezone, endDate, end], offset) => {
        const midnight = Date.parse(end);
        const closedAt = new Date(midnight + offset);
        expect(cycleEndInstant({ endDate, closedAt }, timezone).getTime()).toBe(
          Math.min(midnight, closedAt.getTime()),
        );
      },
    ),
  );
});
