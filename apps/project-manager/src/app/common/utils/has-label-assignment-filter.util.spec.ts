import { createLabelAssignmentFilter } from './create-label-assignment-filter.util.js';
import { hasLabelAssignmentFilter } from './has-label-assignment-filter.util.js';

describe('hasLabelAssignmentFilter', () => {
  const labelId = '01900000-0000-7000-8000-000000000001';

  it('detects labels or label_id filters at any nesting depth', () => {
    const labelFilter = createLabelAssignmentFilter({
      field: 'label_id',
      operator: '$eq',
      value: labelId,
    });
    expect(hasLabelAssignmentFilter(labelFilter)).toBe(true);
    expect(
      hasLabelAssignmentFilter({
        $and: [{ priority: 1 }, { $or: [{ $not: labelFilter }] }],
      }),
    ).toBe(true);
    expect(hasLabelAssignmentFilter({ label_id: labelId })).toBe(true);
  });

  it('detects group filters in both structured and text queries', () => {
    expect(
      hasLabelAssignmentFilter({ $or: [{ label_group_id: labelId }] }),
    ).toBe(true);
    expect(hasLabelAssignmentFilter(null, `-label_group_id:${labelId}`)).toBe(
      true,
    );
    expect(hasLabelAssignmentFilter(null, '"label_group_id:value"')).toBe(
      false,
    );
  });

  it('ignores non-label filters', () => {
    expect(
      hasLabelAssignmentFilter({
        $and: [{ status: { id: labelId } }, { priority: { $eq: 1 } }],
      }),
    ).toBe(false);
    expect(hasLabelAssignmentFilter(null)).toBe(false);
  });

  it('detects unquoted label_id clauses in search queries while ignoring quoted text', () => {
    expect(hasLabelAssignmentFilter(null, `label_id:${labelId}`)).toBe(true);
    expect(hasLabelAssignmentFilter(null, `(-label_id:${labelId})`)).toBe(true);
    expect(hasLabelAssignmentFilter(null, '"label_id:not-a-filter"')).toBe(
      false,
    );
    expect(hasLabelAssignmentFilter(null, 'mylabel_id:value')).toBe(false);
  });
});
