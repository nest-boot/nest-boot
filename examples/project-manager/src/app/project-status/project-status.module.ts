import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { projectStatusTypeEnum } from './enums/project-status-type.enum.js';
import { ProjectStatusRepository } from './repositories/project-status.repository.js';
import { ProjectStatusResolver } from './resolvers/project-status.resolver.js';
import { WorkspaceProjectStatusesResolver } from './resolvers/workspace-project-statuses.resolver.js';
import { ProjectStatusService } from './services/project-status.service.js';
import { WorkspaceProjectStatusesSubscriber } from './subscribers/workspace-project-statuses.subscriber.js';
import { ListProjectStatusesTool } from './tools/list-project-statuses.tool.js';

@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [projectStatusTypeEnum] }),
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    ProjectStatusRepository,
    ProjectStatusService,
    WorkspaceProjectStatusesResolver,
    ProjectStatusResolver,
    WorkspaceProjectStatusesSubscriber,
    ListProjectStatusesTool,
  ],
  exports: [ProjectStatusService, ListProjectStatusesTool],
})
export class ProjectStatusModule {}
