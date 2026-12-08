import type { Issue } from '../entities/issue.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { canonicalizeIssueRelation } from './canonicalize-issue-relation.util.js';

describe('canonicalizeIssueRelation', () => {
  const lowIssue = { id: '0195b6f0-0000-7000-8000-000000000001' } as Issue;
  const highIssue = { id: '0195b6f0-0000-7000-8000-000000000002' } as Issue;

  it('preserves directed BLOCKS and DUPLICATE endpoints while ordering symmetric RELATED tuples', () => {
    expect(
      canonicalizeIssueRelation(highIssue, lowIssue, IssueRelationType.BLOCKS),
    ).toEqual({
      sourceIssue: highIssue,
      targetIssue: lowIssue,
      canonicalType: IssueRelationType.BLOCKS,
    });

    expect(
      canonicalizeIssueRelation(highIssue, lowIssue, IssueRelationType.RELATED),
    ).toEqual({
      sourceIssue: lowIssue,
      targetIssue: highIssue,
      canonicalType: IssueRelationType.RELATED,
    });

    expect(
      canonicalizeIssueRelation(lowIssue, highIssue, IssueRelationType.RELATED),
    ).toEqual({
      sourceIssue: lowIssue,
      targetIssue: highIssue,
      canonicalType: IssueRelationType.RELATED,
    });

    expect(
      canonicalizeIssueRelation(
        highIssue,
        lowIssue,
        IssueRelationType.DUPLICATE,
      ),
    ).toEqual({
      sourceIssue: highIssue,
      targetIssue: lowIssue,
      canonicalType: IssueRelationType.DUPLICATE,
    });
  });
});
