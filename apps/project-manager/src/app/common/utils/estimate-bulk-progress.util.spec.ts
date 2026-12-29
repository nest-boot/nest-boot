import { Count } from '@nest-boot/graphql-connection';

import { estimateBulkProgress } from './estimate-bulk-progress.util.js';

it('reserves 100 percent for cursor exhaustion even if more matches arrive', () => {
  expect(estimateBulkProgress(100, Count.from(400))).toBe(25);
  expect(estimateBulkProgress(400, Count.from(400))).toBe(99);
  expect(estimateBulkProgress(500, Count.from(400))).toBe(99);
});

it('keeps advancing past the connection count limit without reporting completion', () => {
  const bounded = Count.from(10_001);
  const before = estimateBulkProgress(10_000, bounded);
  const after = estimateBulkProgress(20_000, bounded);
  expect(before).toBeGreaterThan(0);
  expect(after).toBeGreaterThan(before);
  expect(after).toBeLessThan(100);
});
