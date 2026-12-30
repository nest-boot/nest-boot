import { type JobContext, Processor } from '@nest-boot/queue';

import { UserBulkUnbanJob } from '../jobs/user-bulk-unban.job.js';
import { UserBulkService } from '../services/user-bulk.service.js';

@Processor(UserBulkUnbanJob)
export class UserBulkUnbanProcessor {
  constructor(private readonly userBulkService: UserBulkService) {}

  async process(job: JobContext<typeof UserBulkUnbanJob>) {
    await this.userBulkService.unbanUsers(job);
  }
}
