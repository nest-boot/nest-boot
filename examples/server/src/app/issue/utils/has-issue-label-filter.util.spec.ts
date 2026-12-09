import { createIssueLabelFilter } from './create-issue-label-filter.util.js';
import { hasIssueLabelFilter } from './has-issue-label-filter.util.js';

describe('hasIssueLabelFilter', () => {
  const labelId = '01900000-0000-7000-8000-000000000001';

  it('detects labelAssignments or label_id filters at any nesting depth', () => {
    const labelFilter = createIssueLabelFilter({
      field: 'label_id',
      operator: '$eq',
      value: labelId,
    });
    expect(hasIssueLabelFilter(labelFilter)).toBe(true);
    expect(
      hasIssueLabelFilter({
        $and: [{ priority: 1 }, { $or: [{ $not: labelFilter }] }],
      }),
    ).toBe(true);
    expect(hasIssueLabelFilter({ label_id: labelId })).toBe(true);
  });

  it('ignores non-label filters', () => {
    expect(
      hasIssueLabelFilter({
        $and: [{ status: { id: labelId } }, { priority: { $eq: 1 } }],
      }),
    ).toBe(false);
    expect(hasIssueLabelFilter(null)).toBe(false);
  });

  it('detects unquoted label_id clauses in search queries while ignoring quoted text', () => {
    expect(hasIssueLabelFilter(null, `label_id:${labelId}`)).toBe(true);
    expect(hasIssueLabelFilter(null, `(-label_id:${labelId})`)).toBe(true);
    expect(hasIssueLabelFilter(null, '"label_id:not-a-filter"')).toBe(false);
    expect(hasIssueLabelFilter(null, 'mylabel_id:value')).toBe(false);
  });
});
