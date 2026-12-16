import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { normalizeIssueSearchQuery } from './normalize-issue-search-query.util.js';

describe('normalizeIssueSearchQuery', () => {
  it('passes through null, undefined, and collapses blank strings to null', () => {
    expect(normalizeIssueSearchQuery(null)).toBeNull();
    expect(normalizeIssueSearchQuery(undefined)).toBeUndefined();
    expect(normalizeIssueSearchQuery('   \t\n ')).toBeNull();
  });

  it('rejects queries longer than 240 characters', () => {
    expect(() => normalizeIssueSearchQuery('a'.repeat(241))).toThrow(
      GraphQLBadUserInputError,
    );
  });

  it('rewrites standalone #number and integer tokens outside quotes and field clauses', () => {
    expect(normalizeIssueSearchQuery('#1')).toBe('(number:1 OR 1)');
    expect(normalizeIssueSearchQuery('  42  ')).toBe('(number:42 OR 42)');
    expect(normalizeIssueSearchQuery('rollout #12')).toBe(
      'rollout (number:12 OR 12)',
    );
    expect(normalizeIssueSearchQuery('(#3 OR #4)')).toBe(
      '((number:3 OR 3) OR (number:4 OR 4))',
    );
    expect(
      normalizeIssueSearchQuery('number:42 "keep #1" \'keep #2\' 100%'),
    ).toBe('number:42 "keep #1" \'keep #2\' 100%');
  });

  it('preserves numeric field clauses even with whitespace or comma lists after :', () => {
    expect(normalizeIssueSearchQuery('priority: 2')).toBe('priority: 2');
    expect(normalizeIssueSearchQuery('number: 42')).toBe('number: 42');
    expect(normalizeIssueSearchQuery('estimate:>=5')).toBe('estimate:>=5');
    expect(normalizeIssueSearchQuery('estimate:>= 5')).toBe('estimate:>= 5');
    expect(normalizeIssueSearchQuery('priority: 1, 2 #7')).toBe(
      'priority: 1, 2 (number:7 OR 7)',
    );
  });

  it('leaves out-of-range integers and tokens beyond the rewrite cap as plain text', () => {
    expect(normalizeIssueSearchQuery('#999999999999')).toBe('#999999999999');
    expect(normalizeIssueSearchQuery('#1 #2 #3 #4 #5 #6')).toBe(
      '(number:1 OR 1) (number:2 OR 2) (number:3 OR 3) (number:4 OR 4) (number:5 OR 5) #6',
    );
  });
});
