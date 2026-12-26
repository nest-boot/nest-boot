import { LockMode } from '@mikro-orm/core';
import { EntityRepository, Repository } from '@nest-boot/database';

import { Issue } from '../entities/issue.entity.js';

@Repository(Issue)
export class IssueRepository extends EntityRepository<Issue> {
  /**
   * Checks whether `targetAncestorId` is `startIssueId` or appears anywhere in its parent chain.
   * @param workspaceId - The current workspace ID.
   * @param startIssueId - Candidate parent issue ID to start walking upwards from.
   * @param targetAncestorId - Issue ID that must not appear as an ancestor.
   * @returns True when setting `startIssueId` as parent of `targetAncestorId` would form a cycle.
   */
  async hasAncestorPath(
    workspaceId: string,
    startIssueId: string,
    targetAncestorId: string,
  ): Promise<boolean> {
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Walk an arbitrary-depth parent chain with a recursive CTE.
    const row = await this.em.execute<{ found?: number }>(
      `with recursive ancestors (issue_id) as (
         select ?::uuid
         union
         select i.parent_id
         from issue i
         inner join ancestors a on i.id = a.issue_id
         where i.workspace_id = ?
           and i.parent_id is not null
       )
       select 1 as found
       from ancestors
       where issue_id = ?::uuid
       limit 1`,
      [startIssueId, workspaceId, targetAncestorId],
      'get',
    );
    return row?.found === 1;
  }

  /**
   * Clears `parent_id` and `sub_issue_position` on direct sub-issues before permanent parent removal.
   * @param parentIds - Parent issue IDs being permanently deleted.
   * @param workspaceId - Optional workspace ID scope.
   */
  async detachChildrenFromParents(
    parentIds: readonly string[],
    workspaceId?: string,
  ): Promise<void> {
    if (parentIds.length === 0) {
      return;
    }
    const children = await this.find(
      {
        parent: { $in: [...parentIds] },
        ...(workspaceId ? { workspace: workspaceId } : {}),
      },
      {
        fields: ['id', 'parent', 'subIssuePosition'],
        orderBy: { id: 'asc' },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    for (const child of children) {
      child.parent = null;
      child.subIssuePosition = null;
    }
  }
}
