import { getAuthAbility, type Workspace } from '@nest-boot/auth';
import {
  FileStatus,
  WorkspaceFile,
  type WorkspaceFileBulkArgs,
  WorkspaceFileConnection,
  WorkspaceFileService,
} from '@nest-boot/file';
import type { JobContext } from '@nest-boot/queue';
import { Injectable } from '@nestjs/common';

import { BulkService } from '@/app/common/services/bulk.service.js';

import { WorkspaceFileBulkDeleteJob } from '../jobs/workspace-file-bulk-delete.job.js';

@Injectable()
export class WorkspaceFileBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly workspaceFileBulkDeleteJob: WorkspaceFileBulkDeleteJob,
    private readonly workspaceFileService: WorkspaceFileService,
  ) {}

  async submit(workspace: Workspace | null, args: WorkspaceFileBulkArgs) {
    getAuthAbility().authorizeUnrestricted('write', WorkspaceFile);
    return await this.bulkService.submit(
      this.workspaceFileBulkDeleteJob,
      workspace,
      args,
      {
        connection: WorkspaceFileConnection,
      },
    );
  }

  async execute(job: JobContext<typeof WorkspaceFileBulkDeleteJob>) {
    await this.bulkService.execute(
      job,
      WorkspaceFileConnection,
      (workspace, criteria) => ({
        count: () =>
          WorkspaceFileConnection.count(criteria, {
            where: { workspace: workspace.id, status: FileStatus.READY },
          }),
        page: (page) =>
          this.workspaceFileService.listWorkspaceFiles(
            { ...criteria, ...page },
            undefined,
            {
              workspace,
            },
          ),
        apply: (id) => this.workspaceFileService.deleteWorkspaceFile(id),
      }),
    );
  }
}
