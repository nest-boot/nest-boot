import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { IssueLabelRepository } from './repositories/issue-label.repository.js';
import { IssueLabelAssignmentRepository } from './repositories/issue-label-assignment.repository.js';
import { IssueLabelResolver } from './resolvers/issue-label.resolver.js';
import { IssueLabelsResolver } from './resolvers/issue-labels.resolver.js';
import { IssueLabelService } from './services/issue-label.service.js';
import { CreateLabelTool } from './tools/create-label.tool.js';
import { DeleteLabelTool } from './tools/delete-label.tool.js';
import { GetLabelTool } from './tools/get-label.tool.js';
import { UpdateLabelTool } from './tools/update-label.tool.js';

const tools = [CreateLabelTool, DeleteLabelTool, GetLabelTool, UpdateLabelTool];

@Module({
  imports: [DatabaseModule, AuthModule, GraphQLConnectionModule],
  providers: [
    IssueLabelRepository,
    IssueLabelAssignmentRepository,
    IssueLabelService,
    IssueLabelResolver,
    IssueLabelsResolver,
    ...tools,
  ],
  exports: [IssueLabelService, ...tools],
})
export class IssueLabelModule {}
