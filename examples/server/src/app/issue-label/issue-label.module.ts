import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { IssueModule } from '@/app/issue/issue.module.js';

import { IssueLabelRepository } from './repositories/issue-label.repository.js';
import { IssueLabelAssignmentRepository } from './repositories/issue-label-assignment.repository.js';
import { IssueLabelResolver } from './resolvers/issue-label.resolver.js';
import { IssueLabelsResolver } from './resolvers/issue-labels.resolver.js';
import { IssueLabelService } from './services/issue-label.service.js';
import { CreateLabelTool } from './tools/create-label.tool.js';
import { DeleteLabelTool } from './tools/delete-label.tool.js';
import { GetLabelTool } from './tools/get-label.tool.js';
import { ListLabelsTool } from './tools/list-labels.tool.js';
import { SetIssueLabelsTool } from './tools/set-issue-labels.tool.js';
import { UpdateLabelTool } from './tools/update-label.tool.js';

const tools = [
  CreateLabelTool,
  DeleteLabelTool,
  GetLabelTool,
  ListLabelsTool,
  SetIssueLabelsTool,
  UpdateLabelTool,
];

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [IssueLabelRepository, IssueLabelAssignmentRepository],
    }),
    AuthModule,
    GraphQLConnectionModule,
    IssueModule,
  ],
  providers: [
    IssueLabelService,
    IssueLabelResolver,
    IssueLabelsResolver,
    ...tools,
  ],
  exports: [IssueLabelService, ...tools],
})
export class IssueLabelModule {}
