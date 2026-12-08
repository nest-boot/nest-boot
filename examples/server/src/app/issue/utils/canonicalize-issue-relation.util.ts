import type { Issue } from '../entities/issue.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

/**
 * Normalizes a directional or symmetric issue relation request into its stored canonical tuple.
 * @param sourceIssue - The source issue (blocker or duplicate for directed types).
 * @param targetIssue - The target issue (blocked or canonical issue for directed types).
 * @param type - The relation type.
 * @returns Canonical source issue, target issue, and persisted relation type.
 */
export function canonicalizeIssueRelation(
  sourceIssue: Issue,
  targetIssue: Issue,
  type: IssueRelationType,
): {
  sourceIssue: Issue;
  targetIssue: Issue;
  canonicalType: IssueRelationType;
} {
  if (
    type === IssueRelationType.RELATED &&
    sourceIssue.id.toLowerCase() > targetIssue.id.toLowerCase()
  ) {
    return {
      sourceIssue: targetIssue,
      targetIssue: sourceIssue,
      canonicalType: IssueRelationType.RELATED,
    };
  }
  return {
    sourceIssue,
    targetIssue,
    canonicalType: type,
  };
}
