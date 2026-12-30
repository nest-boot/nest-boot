import { type JobContext, Processor } from '@nest-boot/queue';

import { UserBulkBanJob } from '../jobs/user-bulk-ban.job.js';
import { UserBulkService } from '../services/user-bulk.service.js';

@Processor(UserBulkBanJob)
export class UserBulkBanProcessor {
  constructor(private readonly userBulkService: UserBulkService) {}

  async process(job: JobContext<typeof UserBulkBanJob>) {
    await this.userBulkService.banUsers(job);
  }
}
