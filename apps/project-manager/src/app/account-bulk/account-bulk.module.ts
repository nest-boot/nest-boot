import { AuthModule } from '@nest-boot/auth';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { UserBulkRenameJob } from './jobs/user-bulk-rename.job.js';
import { WorkspaceBulkCreateJob } from './jobs/workspace-bulk-create.job.js';
import { UserBulkRenameProcessor } from './processors/user-bulk-rename.processor.js';
import { WorkspaceBulkCreateProcessor } from './processors/workspace-bulk-create.processor.js';
import { AccountBulkResolver } from './resolvers/account-bulk.resolver.js';
import { AccountBulkService } from './services/account-bulk.service.js';

const jobs = [UserBulkRenameJob, WorkspaceBulkCreateJob];

@Module({
  imports: [CommonModule, AuthModule, JobHistoryModule.forFeature(jobs)],
  providers: [
    ...jobs,
    AccountBulkService,
    AccountBulkResolver,
    UserBulkRenameProcessor,
    WorkspaceBulkCreateProcessor,
  ],
})
export class AccountBulkModule {}
