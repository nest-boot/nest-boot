import { createIssueLabelFilter } from './create-issue-label-filter.util.js';
import { hasIssueLabelFilter } from './has-issue-label-filter.util.js';

describe('hasIssueLabelFilter', () => {
  const labelId = '01900000-0000-7000-8000-000000000001';

  it('detects labelAssignments or labelId filters at any nesting depth', () => {
    const labelFilter = createIssueLabelFilter({
      field: 'labelId',
      operator: '$eq',
      value: labelId,
    });
    expect(hasIssueLabelFilter(labelFilter)).toBe(true);
    expect(
      hasIssueLabelFilter({
        $and: [{ priority: 1 }, { $or: [{ $not: labelFilter }] }],
      }),
    ).toBe(true);
    expect(hasIssueLabelFilter({ labelId })).toBe(true);
  });

  it('ignores non-label filters', () => {
    expect(
      hasIssueLabelFilter({
        $and: [{ state: { id: labelId } }, { priority: { $eq: 1 } }],
      }),
    ).toBe(false);
    expect(hasIssueLabelFilter(null)).toBe(false);
  });

  it('detects unquoted labelId clauses in search queries while ignoring quoted text', () => {
    expect(hasIssueLabelFilter(null, `labelId:${labelId}`)).toBe(true);
    expect(hasIssueLabelFilter(null, `(-labelId:${labelId})`)).toBe(true);
    expect(hasIssueLabelFilter(null, '"labelId:not-a-filter"')).toBe(false);
    expect(hasIssueLabelFilter(null, 'mylabelId:value')).toBe(false);
  });
});
