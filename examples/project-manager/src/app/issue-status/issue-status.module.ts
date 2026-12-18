import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { issueStatusTypeEnum } from './enums/issue-status-type.enum.js';
import { IssueStatusRepository } from './repositories/issue-status.repository.js';
import { IssueStatusResolver } from './resolvers/issue-status.resolver.js';
import { WorkspaceIssueStatusesResolver } from './resolvers/workspace-issue-statuses.resolver.js';
import { IssueStatusService } from './services/issue-status.service.js';
import { WorkspaceIssueStatusesSubscriber } from './subscribers/workspace-issue-statuses.subscriber.js';
import { CreateIssueStatusTool } from './tools/create-issue-status.tool.js';
import { ListIssueStatusesTool } from './tools/list-issue-statuses.tool.js';
import { MoveIssueStatusTool } from './tools/move-issue-status.tool.js';
import { UpdateIssueStatusTool } from './tools/update-issue-status.tool.js';

const tools = [
  CreateIssueStatusTool,
  ListIssueStatusesTool,
  MoveIssueStatusTool,
  UpdateIssueStatusTool,
];

@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [issueStatusTypeEnum] }),
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    IssueStatusRepository,
    IssueStatusService,
    WorkspaceIssueStatusesResolver,
    IssueStatusResolver,
    WorkspaceIssueStatusesSubscriber,
    ...tools,
  ],
  exports: [IssueStatusService, ...tools],
})
export class IssueStatusModule {}
