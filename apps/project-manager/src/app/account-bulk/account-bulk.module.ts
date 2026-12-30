import { AuthModule } from '@nest-boot/auth';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { UserBulkBanJob } from './jobs/user-bulk-ban.job.js';
import { UserBulkUnbanJob } from './jobs/user-bulk-unban.job.js';
import { WorkspaceBulkCreateJob } from './jobs/workspace-bulk-create.job.js';
import { UserBulkBanProcessor } from './processors/user-bulk-ban.processor.js';
import { UserBulkUnbanProcessor } from './processors/user-bulk-unban.processor.js';
import { WorkspaceBulkCreateProcessor } from './processors/workspace-bulk-create.processor.js';
import { AccountBulkResolver } from './resolvers/account-bulk.resolver.js';
import { AccountBulkService } from './services/account-bulk.service.js';

const jobs = [UserBulkBanJob, UserBulkUnbanJob, WorkspaceBulkCreateJob];

@Module({
  imports: [CommonModule, AuthModule, JobHistoryModule.forFeature(jobs)],
  providers: [
    ...jobs,
    AccountBulkService,
    AccountBulkResolver,
    UserBulkBanProcessor,
    UserBulkUnbanProcessor,
    WorkspaceBulkCreateProcessor,
  ],
})
export class AccountBulkModule {}
