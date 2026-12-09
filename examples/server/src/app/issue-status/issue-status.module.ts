import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { IssueStatusRepository } from './repositories/issue-status.repository.js';
import { IssueStatusResolver } from './resolvers/issue-status.resolver.js';
import { WorkspaceIssueStatusesResolver } from './resolvers/workspace-issue-statuses.resolver.js';
import { IssueStatusService } from './services/issue-status.service.js';
import { WorkspaceIssueStatusesSubscriber } from './subscribers/workspace-issue-statuses.subscriber.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [IssueStatusRepository] }),
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    IssueStatusService,
    WorkspaceIssueStatusesResolver,
    IssueStatusResolver,
    WorkspaceIssueStatusesSubscriber,
  ],
  exports: [IssueStatusService],
})
export class IssueStatusModule {}
