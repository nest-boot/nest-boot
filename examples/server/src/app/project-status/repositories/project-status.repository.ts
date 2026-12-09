import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectStatus } from '../entities/project-status.entity.js';

@Repository(ProjectStatus)
export class ProjectStatusRepository extends EntityRepository<ProjectStatus> {
  async lockWorkspaceConfiguration(workspaceId: string): Promise<void> {
    // Allow concurrent foreign-key checks against the workspace during project creation.
    await this.getEntityManager().execute(
      'select id from workspace where id = ? for no key update',
      [workspaceId],
    );
  }

  async hasActiveProjects(
    workspaceId: string,
    statusId: string,
  ): Promise<boolean> {
    const rows = await this.getEntityManager().execute<{ id: string }[]>(
      'select id from project where workspace_id = ? and status_id = ? and archived_at is null and trashed_at is null limit 1',
      [workspaceId, statusId],
    );
    return rows.length > 0;
  }
}
