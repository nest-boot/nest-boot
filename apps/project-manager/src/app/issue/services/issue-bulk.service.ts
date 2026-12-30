import { getAuthAbility, Workspace } from '@nest-boot/auth';
import type { JobContext } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { Injectable } from '@nestjs/common';

import type {
  BulkAction,
  BulkOperation,
} from '@/app/common/schemas/bulk-payload.schema.js';
import {
  type BulkExecution,
  BulkService,
} from '@/app/common/services/bulk.service.js';
import { bulkLifecycleScope } from '@/app/common/utils/bulk-lifecycle-scope.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueBulkArgs } from '../dtos/issue-bulk.args.js';
import type { IssueBulkUpdateInput } from '../dtos/issue-bulk-update.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueBulkArchiveJob } from '../jobs/issue-bulk-archive.job.js';
import { IssueBulkDeleteJob } from '../jobs/issue-bulk-delete.job.js';
import { IssueBulkUnarchiveJob } from '../jobs/issue-bulk-unarchive.job.js';
import { IssueBulkUpdateJob } from '../jobs/issue-bulk-update.job.js';
import { prepareIssueArgs } from '../utils/prepare-issue-args.util.js';
import { IssueService } from './issue.service.js';
import { IssueLifecycleService } from './issue-lifecycle.service.js';

@Injectable()
export class IssueBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly issueBulkArchiveJob: IssueBulkArchiveJob,
    private readonly issueBulkUnarchiveJob: IssueBulkUnarchiveJob,
    private readonly issueBulkUpdateJob: IssueBulkUpdateJob,
    private readonly issueBulkDeleteJob: IssueBulkDeleteJob,
    private readonly issueService: IssueService,
    private readonly issueLifecycleService: IssueLifecycleService,
  ) {}

  async submit(
    workspace: Workspace | null,
    args: IssueBulkArgs,
    action: BulkAction<IssueBulkUpdateInput>,
  ) {
    const input = action.type === 'update' ? action.input : undefined;
    const ability = getAuthAbility();
    ability.authorizeUnrestricted('write', Issue);
    if (input?.labelIdsToAdd?.length || input?.labelIdsToRemove?.length) {
      ability.authorizeUnrestricted('read', IssueLabel);
    }
    if (input?.cycleId !== undefined) {
      ability.authorizeUnrestricted('read', Cycle);
    }
    const producer = {
      archive: this.issueBulkArchiveJob,
      unarchive: this.issueBulkUnarchiveJob,
      update: this.issueBulkUpdateJob,
      delete: this.issueBulkDeleteJob,
    }[action.type];
    requireWorkspace(workspace);
    return await this.bulkService.submit(producer, args, {
      connection: IssueConnection,
      input,
      validate: () => prepareIssueArgs(args).query,
    });
  }

  archive(job: JobContext<typeof IssueBulkArchiveJob>) {
    return this.execute(job, 'archive', (workspace, id) =>
      this.issueLifecycleService.archiveIssue(workspace, id),
    );
  }

  unarchive(job: JobContext<typeof IssueBulkUnarchiveJob>) {
    return this.execute(job, 'unarchive', (workspace, id) =>
      this.issueLifecycleService.unarchiveIssue(workspace, id),
    );
  }

  delete(job: JobContext<typeof IssueBulkDeleteJob>) {
    return this.execute(job, 'delete', (workspace, id) =>
      this.issueLifecycleService.deleteIssue(workspace, id, false),
    );
  }

  update(job: JobContext<typeof IssueBulkUpdateJob>) {
    return this.execute(job, 'update', (workspace, id) =>
      this.issueService.updateIssue(workspace, id, job.payload.input),
    );
  }

  private async execute(
    job: BulkExecution,
    action: BulkOperation,
    apply: (workspace: Workspace, id: string) => Promise<unknown>,
  ) {
    const scope = bulkLifecycleScope(job.payload, action);
    const workspace = RequestContext.getOrThrow(Workspace);
    await this.bulkService.execute(job, IssueConnection, (criteria) => ({
      count: () =>
        this.issueService.countIssues(workspace, { ...criteria, ...scope }),
      page: (page) =>
        this.issueService.listIssues(workspace, {
          ...criteria,
          ...page,
          ...scope,
        }),
      eligible: (row) =>
        action !== 'unarchive' || !!(row.archivedAt ?? row.trashedAt),
      apply: (id) => apply(workspace, id),
    }));
  }
}
