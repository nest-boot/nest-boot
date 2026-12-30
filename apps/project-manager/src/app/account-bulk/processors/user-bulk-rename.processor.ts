import { type JobContext, Processor } from '@nest-boot/queue';

import { UserBulkRenameJob } from '../jobs/user-bulk-rename.job.js';
import { AccountBulkService } from '../services/account-bulk.service.js';

@Processor(UserBulkRenameJob)
export class UserBulkRenameProcessor {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  async process(job: JobContext<typeof UserBulkRenameJob>) {
    await this.accountBulkService.renameUsers(job);
  }
}
