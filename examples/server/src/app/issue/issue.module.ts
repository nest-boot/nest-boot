import { CustomFieldModule } from '@nest-boot/custom-field';
import { DatabaseModule } from '@nest-boot/database';
import { StorageModule } from '@nest-boot/storage';
import { Module } from '@nestjs/common';

import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

import { Issue } from './entities/issue.entity.js';
import { IssueSequence } from './entities/issue-sequence.entity.js';
import { IssueResolver } from './resolvers/issue.resolver.js';
import { ProjectIssuesResolver } from './resolvers/project-issues.resolver.js';
import { WorkflowStateIssuesResolver } from './resolvers/workflow-state-issues.resolver.js';
import { IssueRetentionScheduler } from './schedulers/issue-retention.scheduler.js';
import { IssueService } from './services/issue.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature([Issue, IssueSequence]),
    CustomFieldModule.forFeature([Issue]),
    StorageModule.forFeature([Issue]),
    WorkflowStateModule,
  ],
  providers: [
    IssueService,
    IssueResolver,
    ProjectIssuesResolver,
    WorkflowStateIssuesResolver,
    IssueRetentionScheduler,
  ],
  exports: [IssueService],
})
export class IssueModule {}
