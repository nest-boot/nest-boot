import {
  AdminUserService,
  PreAuthorize,
  User,
  type UserBanInput,
  Workspace,
  type WorkspaceCreateInput,
  WorkspaceService,
} from '@nest-boot/auth';
import { JobService } from '@nest-boot/job-history';
import type { JobContext, QueueJob } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { ZodValidationException } from '@nest-boot/validator';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ZodError } from 'zod';

import { UserBulkBanJob } from '../jobs/user-bulk-ban.job.js';
import { UserBulkUnbanJob } from '../jobs/user-bulk-unban.job.js';
import { WorkspaceBulkCreateJob } from '../jobs/workspace-bulk-create.job.js';

@Injectable()
export class AccountBulkService {
  constructor(
    private readonly adminUserService: AdminUserService,
    private readonly workspaceService: WorkspaceService,
    private readonly userBulkBanJob: UserBulkBanJob,
    private readonly userBulkUnbanJob: UserBulkUnbanJob,
    private readonly workspaceBulkCreateJob: WorkspaceBulkCreateJob,
    private readonly jobService: JobService,
  ) {}

  @PreAuthorize('ban', User)
  submitBan(ids: string[], input: UserBanInput) {
    const submitterId = RequestContext.getOrThrow(User).id;
    if (ids.some((id) => id.toLowerCase() === submitterId)) {
      throw new BadRequestException(
        'A bulk ban cannot include your own account',
      );
    }
    return this.receipt(this.userBulkBanJob.add({ ids, input }));
  }

  @PreAuthorize('ban', User)
  submitUnban(ids: string[]) {
    return this.receipt(this.userBulkUnbanJob.add({ ids }));
  }

  @PreAuthorize('create', Workspace)
  submitCreate(items: WorkspaceCreateInput[]) {
    return this.receipt(this.workspaceBulkCreateJob.add({ items }));
  }

  async banUsers(job: JobContext<typeof UserBulkBanJob>) {
    const { ids, input } = job.payload;
    await this.execute(job, ids, (id) =>
      this.adminUserService.banUser(id, {
        banReason: input.reason,
        banExpiresIn: input.expiresIn,
      }),
    );
  }

  async unbanUsers(job: JobContext<typeof UserBulkUnbanJob>) {
    await this.execute(job, job.payload.ids, (id) =>
      this.adminUserService.unbanUser(id),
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
