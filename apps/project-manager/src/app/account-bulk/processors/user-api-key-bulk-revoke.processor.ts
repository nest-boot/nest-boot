import { type JobContext, Processor } from '@nest-boot/queue';

import { UserApiKeyBulkRevokeJob } from '../jobs/user-api-key-bulk-revoke.job.js';
import { UserApiKeyBulkService } from '../services/user-api-key-bulk.service.js';

@Processor(UserApiKeyBulkRevokeJob)
export class UserApiKeyBulkRevokeProcessor {
  constructor(private readonly userApiKeyBulkService: UserApiKeyBulkService) {}

  async process(job: JobContext<typeof UserApiKeyBulkRevokeJob>) {
    await this.userApiKeyBulkService.revokeKeys(job);
  }
}
