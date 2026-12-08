import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { assertValidIssueRelationFilter } from './assert-valid-issue-relation-filter.util.js';

describe('assertValidIssueRelationFilter', () => {
  it('accepts canonical issue relation types across nested branches', () => {
    expect(() => {
      assertValidIssueRelationFilter({
        $and: [
          { type: { $eq: 'BLOCKS' } },
          { $or: [{ type: { $in: ['RELATED', 'DUPLICATE'] } }] },
        ],
      });
    }).not.toThrow();
  });

  it('rejects unknown issue relation type filter operands', () => {
    expect(() => {
      assertValidIssueRelationFilter({
        $not: { type: { $eq: 'BLOCKED_BY' } },
      });
    }).toThrow(GraphQLBadUserInputError);
  });
});
