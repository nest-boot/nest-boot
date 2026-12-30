import {
  AdminUserService,
  PreAuthorize,
  User,
  Workspace,
  type WorkspaceCreateInput,
  WorkspaceService,
} from '@nest-boot/auth';
import { JobService } from '@nest-boot/job-history';
import type { JobContext, QueueJob } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { ZodValidationException } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { ZodError } from 'zod';

import type { UserBulkRenameInput } from '../dtos/user-bulk-rename.input.js';
import { UserBulkRenameJob } from '../jobs/user-bulk-rename.job.js';
import { WorkspaceBulkCreateJob } from '../jobs/workspace-bulk-create.job.js';

@Injectable()
export class AccountBulkService {
  constructor(
    private readonly adminUserService: AdminUserService,
    private readonly workspaceService: WorkspaceService,
    private readonly userBulkRenameJob: UserBulkRenameJob,
    private readonly workspaceBulkCreateJob: WorkspaceBulkCreateJob,
    private readonly jobService: JobService,
  ) {}

  @PreAuthorize('update', User)
  submitRename(items: UserBulkRenameInput[]) {
    return this.receipt(this.userBulkRenameJob.add({ items }));
  }

  @PreAuthorize('create', Workspace)
  submitCreate(items: WorkspaceCreateInput[]) {
    return this.receipt(this.workspaceBulkCreateJob.add({ items }));
  }

  async renameUsers(job: JobContext<typeof UserBulkRenameJob>) {
    await this.execute(job, job.payload.items, ({ id, name }) =>
      this.adminUserService.updateUser(id, { name }),
    );
  }

  async createWorkspaces(job: JobContext<typeof WorkspaceBulkCreateJob>) {
    const user = RequestContext.getOrThrow(User);
    await this.execute(job, job.payload.items, (input) =>
      this.workspaceService.createWorkspace(user, input),
    );
  }

  private async receipt(submission: Promise<QueueJob>) {
    const job = await submission.catch((error: unknown) => {
      if (error instanceof ZodError) {
        throw new ZodValidationException(error);
      }
      throw error;
    });
    return { job: await this.jobService.getJobOrThrow(job) };
  }

  private async execute<T>(
    job: Pick<JobContext, 'updateProgress'>,
    items: T[],
    apply: (item: T) => Promise<unknown>,
  ) {
    for (const [index, item] of items.entries()) {
      await apply(item);
      await job.updateProgress(Math.floor(((index + 1) * 100) / items.length));
    }
  }
}
