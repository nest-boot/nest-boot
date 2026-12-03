import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { IssueLabel } from './entities/issue-label.entity.js';
import { IssueLabelAssignment } from './entities/issue-label-assignment.entity.js';
import { IssueLabelResolver } from './resolvers/issue-label.resolver.js';
import { IssueLabelsResolver } from './resolvers/issue-labels.resolver.js';
import { IssueLabelService } from './services/issue-label.service.js';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature({
      entities: [IssueLabel, IssueLabelAssignment],
    }),
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [IssueLabelService, IssueLabelResolver, IssueLabelsResolver],
  exports: [IssueLabelService],
})
export class IssueLabelModule {}
