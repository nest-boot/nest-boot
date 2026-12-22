import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { ProjectLabelRepository } from './repositories/project-label.repository.js';
import { ProjectLabelAssignmentRepository } from './repositories/project-label-assignment.repository.js';
import { ProjectLabelResolver } from './resolvers/project-label.resolver.js';
import { ProjectLabelsResolver } from './resolvers/project-labels.resolver.js';
import { ProjectLabelService } from './services/project-label.service.js';

@Module({
  imports: [DatabaseModule, AuthModule, GraphQLConnectionModule],
  providers: [
    ProjectLabelRepository,
    ProjectLabelAssignmentRepository,
    ProjectLabelService,
    ProjectLabelResolver,
    ProjectLabelsResolver,
  ],
  exports: [ProjectLabelService],
})
export class ProjectLabelModule {}
