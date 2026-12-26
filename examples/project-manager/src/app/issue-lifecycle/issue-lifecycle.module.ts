import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { CycleRepository } from '@/app/issue/repositories/cycle.repository.js';
import { IssueRepository } from '@/app/issue/repositories/issue.repository.js';
import { WorkspaceSettingsRepository } from '@/app/issue/repositories/workspace-settings.repository.js';
import { CycleAssignmentService } from '@/app/issue/services/cycle-assignment.service.js';
import { IssueLifecycleService } from '@/app/issue/services/issue-lifecycle.service.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';

@Module({
  imports: [AuthModule, DatabaseModule, IssueStatusModule],
  providers: [
    IssueRepository,
    CycleRepository,
    WorkspaceSettingsRepository,
    CycleAssignmentService,
    IssueLifecycleService,
  ],
  exports: [IssueLifecycleService, CycleAssignmentService],
})
export class IssueLifecycleModule {}
