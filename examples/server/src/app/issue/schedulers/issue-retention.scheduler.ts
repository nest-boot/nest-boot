import { Cron } from '@nest-boot/schedule';
import { Injectable } from '@nestjs/common';

import { IssueService } from '../services/issue.service.js';

@Injectable()
export class IssueRetentionScheduler {
  constructor(private readonly issueService: IssueService) {}

  @Cron('0 * * * *', {
    timezone: 'UTC',
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedIssues(): Promise<void> {
    await this.issueService.purgeDeletedIssues();
  }
}
