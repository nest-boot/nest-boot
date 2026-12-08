import type { EntityManager } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';

import type { IssueRelationType } from '../enums/issue-relation-type.enum.js';

/**
 * Checks whether a directed path of a given relation type exists from `startIssueId` to `targetIssueId`.
 * @param em - The transactional entity manager.
 * @param workspaceId - The current workspace ID.
 * @param type - Persisted directed relation type (`BLOCKS` or `DUPLICATE`).
 * @param startIssueId - Starting issue ID for graph reachability.
 * @param targetIssueId - Target issue ID to check for reachability.
 * @param excludeRelationId - Optional existing relation ID to ignore during an in-place update.
 * @returns True if `targetIssueId` is reachable from `startIssueId`.
 */
export async function hasIssueRelationPath(
  em: EntityManager,
  workspaceId: string,
  type: IssueRelationType,
  startIssueId: string,
  targetIssueId: string,
  excludeRelationId?: string,
): Promise<boolean> {
  const row = await (em as SqlEntityManager).execute<{ found: number }>(
    `with recursive reachable (issue_id) as (
       select ?::uuid
       union
       select r.related_issue_id
       from issue_relation r
       inner join reachable rec on r.issue_id = rec.issue_id
       where r.workspace_id = ?
         and r.type = ?
         and (?::uuid is null or r.id <> ?::uuid)
     )
     select 1 as found
     from reachable
     where issue_id = ?::uuid
     limit 1`,
    [
      startIssueId,
      workspaceId,
      type,
      excludeRelationId ?? null,
      excludeRelationId ?? null,
      targetIssueId,
    ],
    'get',
  );
  return row?.found === 1;
}
