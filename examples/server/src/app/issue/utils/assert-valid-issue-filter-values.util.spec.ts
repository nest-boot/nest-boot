import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

import { assertValidIssueFilterValues } from './assert-valid-issue-filter-values.util.js';

describe('assertValidIssueFilterValues', () => {
  it('accepts valid status types and int32 bounds across nested filter branches', () => {
    expect(() => {
      assertValidIssueFilterValues({
        status: { type: IssueStatusType.STARTED },
        number: { $eq: 1 },
        priority: { $in: [0, 4] },
        $and: [{ estimate: { $gte: -2_147_483_648, $lte: 2_147_483_647 } }],
        $or: [{ status: { type: { $in: [IssueStatusType.COMPLETED] } } }],
        $not: { priority: { $ne: null } },
      });
    }).not.toThrow();
    expect(() => {
      assertValidIssueFilterValues(null);
    }).not.toThrow();
  });

  it('rejects invalid status types and non-int32 numbers', () => {
    for (const invalid of [
      { status: { type: 'INVALID' } },
      { status: { type: { $in: [IssueStatusType.STARTED, 'INVALID'] } } },
      { number: 9_999_999_999 },
      { priority: 1.5 },
      { $and: [{ estimate: -2_147_483_649 }] },
      { $or: [{ number: '1' }] },
      { $not: { estimate: 2_147_483_648 } },
    ]) {
      expect(() => {
        assertValidIssueFilterValues(invalid);
      }).toThrow(GraphQLBadUserInputError);
    }
  });
});
