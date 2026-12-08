import { AuthModule } from '@nest-boot/auth';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';

import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

import { Issue } from './entities/issue.entity.js';
import { IssueRepository } from './repositories/issue.repository.js';
import { IssueRelationRepository } from './repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from './repositories/issue-sequence.repository.js';
import { IssueResolver } from './resolvers/issue.resolver.js';
import { IssueRelationResolver } from './resolvers/issue-relation.resolver.js';
import { ProjectIssuesResolver } from './resolvers/project-issues.resolver.js';
import { WorkflowStateIssuesResolver } from './resolvers/workflow-state-issues.resolver.js';
import { IssueRetentionScheduler } from './schedulers/issue-retention.scheduler.js';
import { IssueService } from './services/issue.service.js';
import { IssueLifecycleService } from './services/issue-lifecycle.service.js';
import { IssueOrderService } from './services/issue-order.service.js';
import { IssueRelationService } from './services/issue-relation.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [
        IssueRepository,
        IssueRelationRepository,
        IssueSequenceRepository,
      ],
    }),
    CustomFieldModule,
    CustomFieldModule.forFeature([Issue]),
    FileModule.forFeature([Issue]),
    AuthModule,
    FileMarkdownModule,
    GraphQLConnectionModule,
    ProjectModule,
    ScheduleModule,
    WorkflowStateModule,
  ],
  providers: [
    IssueService,
    IssueLifecycleService,
    IssueOrderService,
    IssueRelationService,
    IssueResolver,
    IssueRelationResolver,
    ProjectIssuesResolver,
    WorkflowStateIssuesResolver,
    IssueRetentionScheduler,
  ],
  exports: [
    IssueService,
    IssueLifecycleService,
    IssueOrderService,
    IssueRelationService,
  ],
})
export class IssueModule {}
