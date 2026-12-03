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

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [IssueLabelRepository, IssueLabelAssignmentRepository],
    }),
    AuthModule,
    GraphQLConnectionModule,
    IssueModule,
  ],
  providers: [IssueLabelService, IssueLabelResolver, IssueLabelsResolver],
  exports: [IssueLabelService],
})
export class IssueLabelModule {}
