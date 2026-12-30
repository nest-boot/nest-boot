import { AuthModule } from '@nest-boot/auth';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { UserApiKeyBulkRevokeJob } from './jobs/user-api-key-bulk-revoke.job.js';
import { UserBulkBanJob } from './jobs/user-bulk-ban.job.js';
import { UserBulkUnbanJob } from './jobs/user-bulk-unban.job.js';
import { WorkspaceInvitationBulkAcceptJob } from './jobs/workspace-invitation-bulk-accept.job.js';
import { WorkspaceInvitationBulkRejectJob } from './jobs/workspace-invitation-bulk-reject.job.js';
import { UserApiKeyBulkRevokeProcessor } from './processors/user-api-key-bulk-revoke.processor.js';
import { UserBulkBanProcessor } from './processors/user-bulk-ban.processor.js';
import { UserBulkUnbanProcessor } from './processors/user-bulk-unban.processor.js';
import { WorkspaceInvitationBulkAcceptProcessor } from './processors/workspace-invitation-bulk-accept.processor.js';
import { WorkspaceInvitationBulkRejectProcessor } from './processors/workspace-invitation-bulk-reject.processor.js';
import { AccountBulkResolver } from './resolvers/account-bulk.resolver.js';
import { UserApiKeyBulkService } from './services/user-api-key-bulk.service.js';
import { UserBulkService } from './services/user-bulk.service.js';
import { WorkspaceInvitationBulkService } from './services/workspace-invitation-bulk.service.js';

const jobs = [
  UserBulkBanJob,
  UserBulkUnbanJob,
  WorkspaceInvitationBulkAcceptJob,
  WorkspaceInvitationBulkRejectJob,
  UserApiKeyBulkRevokeJob,
];

@Module({
  imports: [CommonModule, AuthModule, JobHistoryModule.forFeature(jobs)],
  providers: [
    ...jobs,
    UserBulkService,
    WorkspaceInvitationBulkService,
    UserApiKeyBulkService,
    AccountBulkResolver,
    UserBulkBanProcessor,
    UserBulkUnbanProcessor,
    WorkspaceInvitationBulkAcceptProcessor,
    WorkspaceInvitationBulkRejectProcessor,
    UserApiKeyBulkRevokeProcessor,
  ],
})
export class AccountBulkModule {}
