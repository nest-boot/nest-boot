import * as fc from 'fast-check';

import { planMarkdownLinks } from './plan-markdown-links.util.js';

const link = (id: string) => ({ file: { id } });

it('retains exact IDs, removes stale rows and attaches repeated images only once', () => {
  const existing = [link('A'), link('1'), link('a')];
  const plan = planMarkdownLinks(existing, ['a', '01', 'a', '01', '2']);
  expect(plan).toEqual({ remove: existing.slice(0, 2), add: ['01', '2'] });
  expect(plan.remove[0]).toBe(existing[0]);
  expect(planMarkdownLinks(existing, [])).toEqual({
    remove: existing,
    add: [],
  });
});

it('converges to the distinct images and preserves every retained row on subsequent saves', async () => {
  const id = fc.oneof(
    fc.constantFrom('A', 'a', '1', '01', '9223372036854775807'),
    fc.string(),
    fc.uuid(),
  );
  await fc.assert(
    fc.property(fc.uniqueArray(id), fc.array(id), (before, after) => {
      const rows = before.map(link);
      const { remove, add } = planMarkdownLinks(rows, after);
      expect(remove).toEqual(
        rows.filter((row) => !after.includes(row.file.id)),
      );
      expect(add).toEqual(
        [...new Set(after)].filter((value) => !before.includes(value)),
      );
      const saved = rows
        .filter((row) => !remove.includes(row))
        .concat(add.map(link));
      expect(planMarkdownLinks(saved, after.toReversed())).toEqual({
        remove: [],
        add: [],
      });
    }),
  );
});
