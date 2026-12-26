import { LockMode } from '@mikro-orm/core';
import { EntityRepository, Repository } from '@nest-boot/database';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { Project } from '../entities/project.entity.js';

@Repository(Project)
export class ProjectRepository extends EntityRepository<Project> {
  async detachIssues(ids: string[]): Promise<void> {
    const issues = await this.em.find(
      Issue,
      { project: { $in: ids } },
      {
        fields: ['id', 'project'],
        orderBy: { id: 'asc' },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    for (const issue of issues) {
      issue.project = null;
    }
  }
}
