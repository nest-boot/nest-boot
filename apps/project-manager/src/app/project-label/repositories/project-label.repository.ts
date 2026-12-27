import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectLabel } from '../entities/project-label.entity.js';

@Repository(ProjectLabel)
export class ProjectLabelRepository extends EntityRepository<ProjectLabel> {
  // Catalog changes and assignment validation must see a stable group membership.
  async lockCatalog(workspace: string, shared = false) {
    const key = 'project-label:' + workspace;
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
      'select 1 from project_label_assignment a join project_label l on l.id = a.label_id where l.workspace_id = ? and l.id = any(?::uuid[]) group by a.project_id having count(*) >= ? limit 1',
      [workspace, '{' + ids.join(',') + '}', minimum],
    );
    return rows.length > 0;
  }
}
