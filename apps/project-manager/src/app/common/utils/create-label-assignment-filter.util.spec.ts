import { createLabelAssignmentFilter } from './create-label-assignment-filter.util.js';

describe('createLabelAssignmentFilter', () => {
  const labelA = '01900000-0000-7000-8000-000000000001';
  const labelB = '01900000-0000-7000-8000-000000000002';

  it('distinguishes ungrouped labels from missing assignments', () => {
    const filter = (operator: string, value: unknown) =>
      createLabelAssignmentFilter({ field: 'label_group_id', operator, value });
    const grouped = { parent: { $ne: null } };
    expect(filter('$eq', null)).toEqual({ labels: { $none: grouped } });
    expect(filter('$ne', labelA)).toEqual({
      labels: { $none: { parent: labelA } },
    });
    expect(filter('$in', [labelA, null])).toEqual({
      $or: [
        { labels: { $some: { parent: { $in: [labelA] } } } },
        { labels: { $none: grouped } },
      ],
    });
  });

  it('builds collection quantifier filters for $eq and $ne including null', () => {
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$eq',
        value: labelA,
      }),
    ).toEqual({ labels: { $some: { id: labelA } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$eq',
        value: null,
      }),
    ).toEqual({ labels: { $none: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$ne',
        value: labelA,
      }),
    ).toEqual({ labels: { $none: { id: labelA } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$ne',
        value: null,
      }),
    ).toEqual({ labels: { $some: {} } });
  });

  it('handles $in and $nin arrays with empty, null-only, and deduplicated UUID sets', () => {
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [],
      }),
    ).toEqual({ labels: { $some: { id: { $in: [] } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [null],
      }),
    ).toEqual({ labels: { $none: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [labelA, labelB, labelA],
      }),
    ).toEqual({
      labels: { $some: { id: { $in: [labelA, labelB] } } },
    });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [labelA, null],
      }),
    ).toEqual({
      $or: [
        { labels: { $some: { id: { $in: [labelA] } } } },
        { labels: { $none: {} } },
      ],
    });

    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [],
      }),
    ).toEqual({ labels: { $none: { id: { $in: [] } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [null],
      }),
    ).toEqual({ labels: { $some: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [labelA, labelB],
      }),
    ).toEqual({
      labels: { $none: { id: { $in: [labelA, labelB] } } },
    });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [labelA, null],
      }),
    ).toEqual({
      $and: [
        { labels: { $some: {} } },
        { labels: { $none: { id: { $in: [labelA] } } } },
      ],
    });
  });

  it('rejects invalid UUIDs and unsupported operators', () => {
    expect(() =>
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$eq',
        value: 'bad',
      }),
    ).toThrow(
      expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
    );
    expect(() =>
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [labelA, 'bad'],
      }),
    ).toThrow(
      expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
    );
    expect(() =>
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$prefix',
        value: labelA,
      }),
    ).toThrow(
      expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
    );
  });
});
