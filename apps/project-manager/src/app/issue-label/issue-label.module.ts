import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';

import { IssueLabelRepository } from './repositories/issue-label.repository.js';
import { IssueLabelResolver } from './resolvers/issue-label.resolver.js';
import { IssueLabelsResolver } from './resolvers/issue-labels.resolver.js';
import { IssueLabelService } from './services/issue-label.service.js';
import { WorkspaceIssueLabelsSubscriber } from './subscribers/workspace-issue-labels.subscriber.js';
import { CreateIssueLabelTool } from './tools/create-issue-label.tool.js';
import { DeleteIssueLabelTool } from './tools/delete-issue-label.tool.js';
import { GetIssueLabelTool } from './tools/get-issue-label.tool.js';
import { UpdateIssueLabelTool } from './tools/update-issue-label.tool.js';

const tools = [
  CreateIssueLabelTool,
  DeleteIssueLabelTool,
  GetIssueLabelTool,
  UpdateIssueLabelTool,
];

@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [LabelGroupType] }),
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    IssueLabelRepository,
    IssueLabelService,
    WorkspaceIssueLabelsSubscriber,
    IssueLabelResolver,
    IssueLabelsResolver,
    ...tools,
  ],
  exports: [IssueLabelService, ...tools],
})
export class IssueLabelModule {}
