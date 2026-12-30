import type { Workspace } from '@nest-boot/auth';
import {
  FileStatus,
  WorkspaceFile,
  type WorkspaceFileBulkArgs,
  WorkspaceFileConnection,
  WorkspaceFileService,
} from '@nest-boot/file';
import type { JobExecution } from '@nest-boot/queue';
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
    return await this.bulkService.submit(
      this.workspaceFileBulkDeleteJob,
      workspace,
      args,
      {
        connection: WorkspaceFileConnection,
        permissions: [
          [WorkspaceFile, 'read'],
          [WorkspaceFile, 'delete'],
        ],
      },
    );
  }

  async execute(job: JobExecution<typeof WorkspaceFileBulkDeleteJob>) {
    await this.bulkService.execute(
      job,
      WorkspaceFileConnection,
      [WorkspaceFile],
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
