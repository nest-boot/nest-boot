import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { ProjectModule } from '@/app/project/project.module.js';

import { ProjectLabelRepository } from './repositories/project-label.repository.js';
import { ProjectLabelAssignmentRepository } from './repositories/project-label-assignment.repository.js';
import { ProjectLabelResolver } from './resolvers/project-label.resolver.js';
import { ProjectLabelsResolver } from './resolvers/project-labels.resolver.js';
import { ProjectLabelService } from './services/project-label.service.js';
import { ListProjectLabelsTool } from './tools/list-project-labels.tool.js';
import { SetProjectLabelsTool } from './tools/set-project-labels.tool.js';

const tools = [ListProjectLabelsTool, SetProjectLabelsTool];

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [ProjectLabelRepository, ProjectLabelAssignmentRepository],
    }),
    AuthModule,
    GraphQLConnectionModule,
    ProjectModule,
  ],
  providers: [
    ProjectLabelService,
    ProjectLabelResolver,
    ProjectLabelsResolver,
    ...tools,
  ],
  exports: tools,
})
export class ProjectLabelModule {}
