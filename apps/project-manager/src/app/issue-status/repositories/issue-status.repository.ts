import { EntityRepository, Repository } from '@nest-boot/database';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import { WorkspaceSettings } from '@/app/issue/entities/workspace-settings.entity.js';

import { IssueStatus } from '../entities/issue-status.entity.js';

@Repository(IssueStatus)
export class IssueStatusRepository extends EntityRepository<IssueStatus> {
  async configuredDefaultId(workspace: string) {
    const settings = await this.em.findOne(
      WorkspaceSettings,
      { workspace },
      { fields: ['defaultIssueStatus'] },
    );
    return settings?.defaultIssueStatus?.id;
  }

  async hasActiveIssues(
    workspaceId: string,
    statusId: string,
  ): Promise<boolean> {
    const issue = await this.em.findOne(
      Issue,
      {
        workspace: workspaceId,
        status: statusId,
        archivedAt: null,
        trashedAt: null,
      },
      { fields: ['id'] },
    );
    return issue !== null;
  }
}
