import { AuthModule } from '@nest-boot/auth';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';

import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';

import { ProjectConnection } from './dtos/project.connection.js';
import { Project } from './entities/project.entity.js';
import { ProjectRepository } from './repositories/project.repository.js';
import { ProjectResolver } from './resolvers/project.resolver.js';
import { ProjectRetentionScheduler } from './schedulers/project-retention.scheduler.js';
import { ProjectService } from './services/project.service.js';
import { ArchiveProjectTool } from './tools/archive-project.tool.js';
import { CountProjectsTool } from './tools/count-projects.tool.js';
import { CreateProjectTool } from './tools/create-project.tool.js';
import { DeleteProjectTool } from './tools/delete-project.tool.js';
import { GetProjectTool } from './tools/get-project.tool.js';
import { ListProjectsTool } from './tools/list-projects.tool.js';
import { UnarchiveProjectTool } from './tools/unarchive-project.tool.js';
import { UpdateProjectTool } from './tools/update-project.tool.js';

const tools = [
  ArchiveProjectTool,
  CountProjectsTool,
  CreateProjectTool,
  DeleteProjectTool,
  GetProjectTool,
  ListProjectsTool,
  UnarchiveProjectTool,
  UpdateProjectTool,
];

@Module({
  imports: [
    DatabaseModule,
    CustomFieldModule.forFeature([Project]),
    CustomViewModule.forFeature([ProjectConnection]),
    AuthModule,
    GraphQLConnectionModule,
    ProjectStatusModule,
    ScheduleModule,
  ],
  providers: [
    ProjectRepository,
    ProjectService,
    ProjectResolver,
    ProjectRetentionScheduler,
    ...tools,
  ],
  exports: [ProjectService, ...tools],
})
export class ProjectModule {}
