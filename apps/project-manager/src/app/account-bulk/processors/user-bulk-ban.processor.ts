import { type JobContext, Processor } from '@nest-boot/queue';

import { UserBulkBanJob } from '../jobs/user-bulk-ban.job.js';
import { AccountBulkService } from '../services/account-bulk.service.js';

@Processor(UserBulkBanJob)
export class UserBulkBanProcessor {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  async process(job: JobContext<typeof UserBulkBanJob>) {
    await this.accountBulkService.banUsers(job);
  }
}
