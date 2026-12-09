import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { assertValidIssueQueryClauses } from './assert-valid-issue-query-clauses.util.js';

describe('assertValidIssueQueryClauses', () => {
  it('accepts valid status_type and int32 clauses including unquoted null', () => {
    expect(() => {
      assertValidIssueQueryClauses(
        'status_type:STARTED,COMPLETED priority:null estimate:>=5 number:42 "status_type:INVALID"',
      );
    }).not.toThrow();
  });

  it('rejects invalid status_type values, quoted null, floats, and out-of-range integers', () => {
    for (const invalid of [
      'status_type:INVALID',
      'status_type:"null"',
      'priority:"null"',
      'priority:1.5',
      'number:1e20',
      'estimate:2147483648',
      'priority:-2147483649',
      'number:"  "',
    ]) {
      expect(() => {
        assertValidIssueQueryClauses(invalid);
      }).toThrow(GraphQLBadUserInputError);
    }
  });
});
