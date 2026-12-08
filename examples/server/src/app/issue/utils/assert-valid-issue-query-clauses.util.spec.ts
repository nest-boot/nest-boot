import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { assertValidIssueQueryClauses } from './assert-valid-issue-query-clauses.util.js';

describe('assertValidIssueQueryClauses', () => {
  it('accepts valid stateType and int32 clauses including unquoted null', () => {
    expect(() => {
      assertValidIssueQueryClauses(
        'stateType:STARTED,COMPLETED priority:null estimate:>=5 number:42 "stateType:INVALID"',
      );
    }).not.toThrow();
  });

  it('rejects invalid stateType values, quoted null, floats, and out-of-range integers', () => {
    for (const invalid of [
      'stateType:INVALID',
      'stateType:"null"',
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
