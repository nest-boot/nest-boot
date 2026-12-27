import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueLabel } from '../entities/issue-label.entity.js';

@Repository(IssueLabel)
export class IssueLabelRepository extends EntityRepository<IssueLabel> {
  // Catalog changes and assignment validation must see a stable group membership.
  async lockCatalog(workspace: string, shared = false) {
    const key = 'issue-label:' + workspace;
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Transaction-scoped shared/exclusive advisory locks have no ORM equivalent.
    await this.em.execute(
      shared
        ? 'select pg_advisory_xact_lock_shared(hashtextextended(?, 0))'
        : 'select pg_advisory_xact_lock(hashtextextended(?, 0))',
      [key],
    );
  }

  async byName(workspace: string, name: string) {
    const escaped = name.replace(/[\\%_]/g, '\\$&');
    return await this.findOne({ workspace, name: { $ilike: escaped } });
  }

  async hasAssignments(workspace: string, ids: string[], minimum: number) {
    if (!ids.length) {
      return false;
    }
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Check the implicit assignment pivot, including archived and trashed records.
    const rows = await this.em.execute(
      'select 1 from issue_label_assignment a join issue_label l on l.id = a.label_id where l.workspace_id = ? and l.id = any(?::uuid[]) group by a.issue_id having count(*) >= ? limit 1',
      [workspace, '{' + ids.join(',') + '}', minimum],
    );
    return rows.length > 0;
  }
}
