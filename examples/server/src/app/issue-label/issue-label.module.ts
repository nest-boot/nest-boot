import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { IssueLabel } from './entities/issue-label.entity.js';
import { IssueLabelAssignment } from './entities/issue-label-assignment.entity.js';
import { IssueLabelResolver } from './resolvers/issue-label.resolver.js';
import { IssueLabelsResolver } from './resolvers/issue-labels.resolver.js';
import { IssueLabelService } from './services/issue-label.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({
      entities: [IssueLabel, IssueLabelAssignment],
    }),
  ],
  providers: [IssueLabelService, IssueLabelResolver, IssueLabelsResolver],
  exports: [IssueLabelService],
})
export class IssueLabelModule {}
