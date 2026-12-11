import { EntityRepository, Repository } from '@nest-boot/database';

import { Project } from '../entities/project.entity.js';

@Repository(Project)
export class ProjectRepository extends EntityRepository<Project> {
  async detachIssues(ids: string[]): Promise<void> {
    // Clear only the project side of the workspace-scoped Issue–Project relation.
    await this.getEntityManager().execute(
      'update issue set project_id = null where project_id = any(?::uuid[])',
      [`{${ids.join(',')}}`],
      'run',
    );
  }
}
