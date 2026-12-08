import type { z } from 'zod';

import type { IssueRelation } from '@/app/issue/entities/issue-relation.entity.js';

import type { issueRelationToolResultSchema } from '../schemas/issue-relation-tool-result.schema.js';

/**
 * Returns the issue relation fields used by workspace tools.
 * @param relation - Canonical issue relation loaded by the issue service.
 * @returns A serializable issue relation summary.
 */
export function toIssueRelationToolResult(
  relation: IssueRelation,
): z.output<typeof issueRelationToolResultSchema> {
  return {
    id: relation.id,
    type: relation.type,
    issueId: relation.issue.id,
    relatedIssueId: relation.relatedIssue.id,
  };
}
