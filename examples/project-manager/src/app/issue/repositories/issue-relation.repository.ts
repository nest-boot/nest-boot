import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

export interface DirectedRelationPathQuery {
  workspaceId: string;
  type: IssueRelationType;
  startIssueId: string;
  targetIssueId: string;
  excludeRelationId?: string;
}

@Repository(IssueRelation)
export class IssueRelationRepository extends EntityRepository<IssueRelation> {
  /**
   * Checks whether a directed path of `type` exists from `startIssueId` to `targetIssueId`.
   * @param query - Workspace, relation type, endpoints, and optional excluded relation ID.
   * @returns True when `targetIssueId` is reachable from `startIssueId`.
   */
  async hasDirectedPath(query: DirectedRelationPathQuery): Promise<boolean> {
    const {
      workspaceId,
      type,
      startIssueId,
      targetIssueId,
      excludeRelationId,
    } = query;
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Use a recursive CTE to detect cycles across directed relations.
    const row = await this.em.execute<{ found?: number }>(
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
}
