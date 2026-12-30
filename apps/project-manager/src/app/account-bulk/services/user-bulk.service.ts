import {
  AdminUserService,
  authorize,
  User,
  type UserBanInput,
  type UserBulkArgs,
  UserConnection,
  UserService,
} from '@nest-boot/auth';
import type { JobContext } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { Injectable } from '@nestjs/common';

import {
  type BulkExecution,
  BulkService,
} from '@/app/common/services/bulk.service.js';

import { UserBulkBanJob } from '../jobs/user-bulk-ban.job.js';
import { UserBulkUnbanJob } from '../jobs/user-bulk-unban.job.js';

@Injectable()
export class UserBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly userService: UserService,
    private readonly adminUserService: AdminUserService,
    private readonly userBulkBanJob: UserBulkBanJob,
    private readonly userBulkUnbanJob: UserBulkUnbanJob,
  ) {}

  submit(
    args: UserBulkArgs,
    action: { type: 'ban'; input: UserBanInput } | { type: 'unban' },
  ) {
    authorize('read', User);
    authorize('ban', User);
    if (action.type === 'unban') {
      return this.bulkService.submit(this.userBulkUnbanJob, args, {
        connection: UserConnection,
      });
    }
    return this.bulkService.submit(this.userBulkBanJob, args, {
      connection: UserConnection,
      input: Object.keys(action.input).length ? action.input : undefined,
    });
  }

  banUsers(job: JobContext<typeof UserBulkBanJob>) {
    const { input } = job.payload;
    return this.moderate(job, (id) =>
      this.adminUserService.banUser(id, {
        banReason: input?.reason,
        banExpiresIn: input?.expiresIn,
      }),
    );
  }

  unbanUsers(job: JobContext<typeof UserBulkUnbanJob>) {
    return this.moderate(job, (id) => this.adminUserService.unbanUser(id));
  }

  private moderate(job: BulkExecution, apply: (id: string) => Promise<User>) {
    const submitter = RequestContext.getOrThrow(User);
    return this.bulkService.execute(job, UserConnection, (criteria) => ({
      count: () => this.userService.getUserCount(criteria),
      page: (page) =>
        this.userService.getUserConnection({ ...criteria, ...page }),
      eligible: (user) => user.id !== submitter.id,
      apply,
    }));
  }
}
