import { type JobContext, Processor } from '@nest-boot/queue';

import { UserBulkUnbanJob } from '../jobs/user-bulk-unban.job.js';
import { AccountBulkService } from '../services/account-bulk.service.js';

@Processor(UserBulkUnbanJob)
export class UserBulkUnbanProcessor {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  async process(job: JobContext<typeof UserBulkUnbanJob>) {
    await this.accountBulkService.unbanUsers(job);
  }
}
