import type { Workspace } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import {
  type BulkExecution,
  BulkService,
} from '@/app/common/services/bulk.service.js';
import { bulkLifecycleScope } from '@/app/common/utils/bulk-lifecycle-scope.util.js';

import { ProjectConnection } from '../dtos/project.connection.js';
import type { ProjectBulkArgs } from '../dtos/project-bulk.args.js';
import { ProjectBulkArchiveJob } from '../jobs/project-bulk-archive.job.js';
import { ProjectBulkDeleteJob } from '../jobs/project-bulk-delete.job.js';
import { ProjectBulkUnarchiveJob } from '../jobs/project-bulk-unarchive.job.js';
import { ProjectBulkUpdateJob } from '../jobs/project-bulk-update.job.js';
import { projectBulkActionSchema } from '../schemas/project-bulk-action.schema.js';
import { ProjectService } from './project.service.js';

@Injectable()
export class ProjectBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly projectBulkArchiveJob: ProjectBulkArchiveJob,
    private readonly projectBulkUnarchiveJob: ProjectBulkUnarchiveJob,
    private readonly projectBulkUpdateJob: ProjectBulkUpdateJob,
    private readonly projectBulkDeleteJob: ProjectBulkDeleteJob,
    private readonly projectService: ProjectService,
  ) {}

  async submit(
    workspace: Workspace | null,
    args: ProjectBulkArgs,
    action: z.output<typeof projectBulkActionSchema>,
  ) {
    const input =
      action.type === 'projectBulkUpdate' ? action.input : undefined;
    const producer = {
      projectBulkArchive: this.projectBulkArchiveJob,
      projectBulkUnarchive: this.projectBulkUnarchiveJob,
      projectBulkUpdate: this.projectBulkUpdateJob,
      projectBulkDelete: this.projectBulkDeleteJob,
    }[action.type];
    return await this.bulkService.submit(producer, workspace, args, {
      connection: ProjectConnection,
      input,
      validate: () => {
        this.projectService.validateFilters(args);
        return args.query;
      },
    });
  }

  async execute(
    job: BulkExecution,
    operation: z.input<typeof projectBulkActionSchema>,
  ) {
    const action = projectBulkActionSchema.parse(operation);
    const scope = bulkLifecycleScope(job.data, action.type);
    await this.bulkService.execute(
      job,
      ProjectConnection,
      (workspace, criteria) => ({
        count: () =>
          this.projectService.count(workspace, { ...criteria, ...scope }),
        page: (page) =>
          this.projectService.list(workspace, {
            ...criteria,
            ...page,
            ...scope,
          }),
        eligible: (row) =>
          action.type !== 'projectBulkUnarchive' ||
          !!(row.archivedAt ?? row.trashedAt),
        apply: (id) => {
          switch (action.type) {
            case 'projectBulkArchive':
              return this.projectService.archiveProject(workspace, id);
            case 'projectBulkUnarchive':
              return this.projectService.unarchiveProject(workspace, id);
            case 'projectBulkDelete':
              return this.projectService.deleteProject(workspace, id);
            case 'projectBulkUpdate':
              return this.projectService.update(workspace, id, action.input);
          }
        },
      }),
    );
  }
}
