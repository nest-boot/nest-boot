import { Cron } from '@nest-boot/schedule';
import { Injectable } from '@nestjs/common';

import { IssueLifecycleService } from '../services/issue-lifecycle.service.js';

@Injectable()
export class IssueRetentionScheduler {
  constructor(private readonly issueLifecycleService: IssueLifecycleService) {}

  @Cron('0 * * * *', {
    timezone: 'UTC',
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedIssues(): Promise<void> {
    await this.issueLifecycleService.purgeDeletedIssues();
  }
}
