import * as fc from 'fast-check';

import { nextCycleName } from './next-cycle-name.util.js';

it('increments only separated decimal suffixes in the same series', () => {
  for (const name of [
    null,
    'Sprint',
    'Q7',
    '2026',
    'Sprint_10',
    'Sprint #1',
    'Release 2 notes',
    'Other\nSprint 1',
    '-1',
    'Sprint ',
  ]) {
    expect(nextCycleName(name)).toBeNull();
  }
  expect(nextCycleName('Sprint 007', 'Custom')).toBeNull();
  expect(nextCycleName('Sprint 007', 'Other 3')).toBeNull();
  expect(nextCycleName('Sprint 007', 'Sprint 9')).toBe('Sprint 008');
  expect(nextCycleName('ABC-999')).toBe('ABC-1000');
  expect(nextCycleName('迭代 000')).toBe('迭代 001');
  expect(nextCycleName('S ' + '9'.repeat(118))).toBeNull();
  expect(nextCycleName('S ' + '9'.repeat(117))).toBe('S 1' + '0'.repeat(117));
});

it('preserves the prefix and minimum width across a sequence of names', async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom('Q4 ', '迭代 ', 'Release-'),
      fc.integer({ min: 0, max: 9999 }),
      fc.integer({ min: 1, max: 7 }),
      fc.integer({ min: 1, max: 12 }),
      (prefix, n, width, steps) => {
        const format = (i: number) => prefix + String(i).padStart(width, '0');
        let value: string | null = format(n);
        for (let j = 1; j <= steps; j++) {
          value = nextCycleName(value);
          expect(value).toBe(format(n + j));
        }
      },
    ),
  );
});
