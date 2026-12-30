import type { Workspace } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import {
  type BulkExecution,
  type BulkPermission,
  BulkService,
} from '@/app/common/services/bulk.service.js';
import { bulkLifecycleScope } from '@/app/common/utils/bulk-lifecycle-scope.util.js';
import { hasLabelAssignmentFilter } from '@/app/common/utils/has-label-assignment-filter.util.js';
import { hasRelationFilter } from '@/app/common/utils/has-relation-filter.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueBulkArgs } from '../dtos/issue-bulk.args.js';
import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueBulkArchiveJob } from '../jobs/issue-bulk-archive.job.js';
import { IssueBulkDeleteJob } from '../jobs/issue-bulk-delete.job.js';
import { IssueBulkUnarchiveJob } from '../jobs/issue-bulk-unarchive.job.js';
import { IssueBulkUpdateJob } from '../jobs/issue-bulk-update.job.js';
import { issueBulkActionSchema } from '../schemas/issue-bulk-action.schema.js';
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
    action: z.output<typeof issueBulkActionSchema>,
  ) {
    const permissions: BulkPermission[] = [
      [Issue, 'read'],
      [Issue, action.type === 'issueBulkDelete' ? 'delete' : 'update'],
    ];
    const input = action.type === 'issueBulkUpdate' ? action.input : undefined;
    if (
      hasLabelAssignmentFilter(args.filter, args.query) ||
      input?.labelIdsToAdd?.length ||
      input?.labelIdsToRemove?.length
    ) {
      permissions.push([IssueLabel, 'read']);
    }
    if (
      hasRelationFilter(args.filter, args.query, 'cycle', 'cycle_id') ||
      input?.cycleId !== undefined
    ) {
      permissions.push([Cycle, 'read']);
    }
    const producer = {
      issueBulkArchive: this.issueBulkArchiveJob,
      issueBulkUnarchive: this.issueBulkUnarchiveJob,
      issueBulkUpdate: this.issueBulkUpdateJob,
      issueBulkDelete: this.issueBulkDeleteJob,
    }[action.type];
    return await this.bulkService.submit(producer, workspace, args, {
      connection: IssueConnection,
      input,
      permissions,
      validate: () => prepareIssueArgs(args).query,
    });
  }

  async execute(
    job: BulkExecution,
    operation: z.input<typeof issueBulkActionSchema>,
  ) {
    const action = issueBulkActionSchema.parse(operation);
    const scope = bulkLifecycleScope(job.data, action.type);
    await this.bulkService.execute(
      job,
      IssueConnection,
      [Issue, IssueLabel, Cycle],
      (workspace, criteria) => ({
        count: () =>
          this.issueService.countIssues(workspace, { ...criteria, ...scope }),
        page: (page) =>
          this.issueService.listIssues(workspace, {
            ...criteria,
            ...page,
            ...scope,
          }),
        eligible: (row) =>
          action.type !== 'issueBulkUnarchive' ||
          !!(row.archivedAt ?? row.trashedAt),
        apply: (id) => {
          switch (action.type) {
            case 'issueBulkArchive':
              return this.issueLifecycleService.archiveIssue(workspace, id);
            case 'issueBulkUnarchive':
              return this.issueLifecycleService.unarchiveIssue(workspace, id);
            case 'issueBulkDelete':
              return this.issueLifecycleService.deleteIssue(
                workspace,
                id,
                false,
              );
            case 'issueBulkUpdate':
              return this.issueService.updateIssue(workspace, id, action.input);
          }
        },
      }),
    );
  }
}
