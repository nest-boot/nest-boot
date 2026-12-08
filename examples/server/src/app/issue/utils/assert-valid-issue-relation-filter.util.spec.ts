import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { assertValidIssueRelationFilter } from './assert-valid-issue-relation-filter.util.js';

describe('assertValidIssueRelationFilter', () => {
  it('accepts valid IssueRelationType values across nested filter branches and query clauses', () => {
    expect(() => {
      assertValidIssueRelationFilter(
        {
          $and: [
            { type: { $eq: 'BLOCKS' } },
            { $or: [{ type: { $in: ['RELATED', 'DUPLICATE'] } }] },
          ],
        },
        'type:DUPLICATE type:null',
      );
    }).not.toThrow();
  });

  it('rejects unknown issue relation type operands in filter or query syntax', () => {
    expect(() => {
      assertValidIssueRelationFilter({
        $not: { type: { $eq: 'UNKNOWN_TYPE' } },
      });
    }).toThrow(GraphQLBadUserInputError);

    expect(() => {
      assertValidIssueRelationFilter(undefined, 'type:UNKNOWN_TYPE');
    }).toThrow(GraphQLBadUserInputError);

    expect(() => {
      assertValidIssueRelationFilter(undefined, 'type:"null"');
    }).toThrow(GraphQLBadUserInputError);
  });
});
