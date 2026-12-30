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
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';

import { ProjectConnection } from '../dtos/project.connection.js';
import type { ProjectBulkArgs } from '../dtos/project-bulk.args.js';
import type { ProjectBulkUpdateInput } from '../dtos/project-bulk-update.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectBulkArchiveJob } from '../jobs/project-bulk-archive.job.js';
import { ProjectBulkDeleteJob } from '../jobs/project-bulk-delete.job.js';
import { ProjectBulkUnarchiveJob } from '../jobs/project-bulk-unarchive.job.js';
import { ProjectBulkUpdateJob } from '../jobs/project-bulk-update.job.js';
import { ProjectService } from './project.service.js';
import { ProjectMemberService } from './project-member.service.js';

@Injectable()
export class ProjectBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly projectMemberService: ProjectMemberService,
    private readonly projectBulkArchiveJob: ProjectBulkArchiveJob,
    private readonly projectBulkUnarchiveJob: ProjectBulkUnarchiveJob,
    private readonly projectBulkUpdateJob: ProjectBulkUpdateJob,
    private readonly projectBulkDeleteJob: ProjectBulkDeleteJob,
    private readonly projectService: ProjectService,
  ) {}

  async submit(
    workspace: Workspace | null,
    args: ProjectBulkArgs,
    action: BulkAction<ProjectBulkUpdateInput>,
  ) {
    const input = action.type === 'update' ? action.input : undefined;
    const ability = getAuthAbility();
    ability.authorizeUnrestricted('write', Project);
    if (input?.labelIdsToAdd?.length || input?.labelIdsToRemove?.length) {
      ability.authorizeUnrestricted('read', ProjectLabel);
    }
    const currentWorkspace = requireWorkspace(workspace);
    if (input) {
      this.projectMemberService.authorizeChanges(currentWorkspace.id, input);
    }
    const producer = {
      archive: this.projectBulkArchiveJob,
      unarchive: this.projectBulkUnarchiveJob,
      update: this.projectBulkUpdateJob,
      delete: this.projectBulkDeleteJob,
    }[action.type];
    return await this.bulkService.submit(producer, args, {
      connection: ProjectConnection,
      input,
      validate: () => {
        this.projectService.validateFilters(args);
        return args.query;
      },
    });
  }

  archive(job: JobContext<typeof ProjectBulkArchiveJob>) {
    return this.execute(job, 'archive', (workspace, id) =>
      this.projectService.archiveProject(workspace, id),
    );
  }

  unarchive(job: JobContext<typeof ProjectBulkUnarchiveJob>) {
    return this.execute(job, 'unarchive', (workspace, id) =>
      this.projectService.unarchiveProject(workspace, id),
    );
  }

  delete(job: JobContext<typeof ProjectBulkDeleteJob>) {
    return this.execute(job, 'delete', (workspace, id) =>
      this.projectService.deleteProject(workspace, id),
    );
  }

  update(job: JobContext<typeof ProjectBulkUpdateJob>) {
    return this.execute(job, 'update', (workspace, id) =>
      this.projectService.update(workspace, id, job.payload.input),
    );
  }

  private async execute(
    job: BulkExecution,
    action: BulkOperation,
    apply: (workspace: Workspace, id: string) => Promise<unknown>,
  ) {
    const scope = bulkLifecycleScope(job.payload, action);
    const workspace = RequestContext.getOrThrow(Workspace);
    await this.bulkService.execute(job, ProjectConnection, (criteria) => ({
      count: () =>
        this.projectService.count(workspace, { ...criteria, ...scope }),
      page: (page) =>
        this.projectService.list(workspace, {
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
