import { EntityRepository, Repository } from '@nest-boot/database';

import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectStatus } from '../entities/project-status.entity.js';

@Repository(ProjectStatus)
export class ProjectStatusRepository extends EntityRepository<ProjectStatus> {
  async lockWorkspaceConfiguration(workspaceId: string): Promise<void> {
    // Allow concurrent foreign-key checks against the workspace during project creation.
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- FOR NO KEY UPDATE permits concurrent foreign key checks.
    await this.em.execute(
      'select id from workspace where id = ? for no key update',
      [workspaceId],
    );
  }

  async hasActiveProjects(
    workspaceId: string,
    statusId: string,
  ): Promise<boolean> {
    const project = await this.em.findOne(
      Project,
      {
        workspace: workspaceId,
        status: statusId,
        archivedAt: null,
        trashedAt: null,
      },
      { fields: ['id'] },
    );
    return project !== null;
  }
}
