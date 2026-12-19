import { createLabelAssignmentFilter } from './create-label-assignment-filter.util.js';

describe('createLabelAssignmentFilter', () => {
  const labelA = '01900000-0000-7000-8000-000000000001';
  const labelB = '01900000-0000-7000-8000-000000000002';

  it('builds collection quantifier filters for $eq and $ne including null', () => {
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$eq',
        value: labelA,
      }),
    ).toEqual({ labelAssignments: { $some: { label: { id: labelA } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$eq',
        value: null,
      }),
    ).toEqual({ labelAssignments: { $none: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$ne',
        value: labelA,
      }),
    ).toEqual({ labelAssignments: { $none: { label: { id: labelA } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$ne',
        value: null,
      }),
    ).toEqual({ labelAssignments: { $some: {} } });
  });

  it('handles $in and $nin arrays with empty, null-only, and deduplicated UUID sets', () => {
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [],
      }),
    ).toEqual({ labelAssignments: { $some: { label: { id: { $in: [] } } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [null],
      }),
    ).toEqual({ labelAssignments: { $none: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [labelA, labelB, labelA],
      }),
    ).toEqual({
      labelAssignments: { $some: { label: { id: { $in: [labelA, labelB] } } } },
    });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$in',
        value: [labelA, null],
      }),
    ).toEqual({
      $or: [
        { labelAssignments: { $some: { label: { id: { $in: [labelA] } } } } },
        { labelAssignments: { $none: {} } },
      ],
    });

    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [],
      }),
    ).toEqual({ labelAssignments: { $none: { label: { id: { $in: [] } } } } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [null],
      }),
    ).toEqual({ labelAssignments: { $some: {} } });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [labelA, labelB],
      }),
    ).toEqual({
      labelAssignments: { $none: { label: { id: { $in: [labelA, labelB] } } } },
    });
    expect(
      createLabelAssignmentFilter({
        field: 'label_id',
        operator: '$nin',
        value: [labelA, null],
      }),
    ).toEqual({
      $and: [
        { labelAssignments: { $some: {} } },
        { labelAssignments: { $none: { label: { id: { $in: [labelA] } } } } },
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
