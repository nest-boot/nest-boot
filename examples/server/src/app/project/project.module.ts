import { AuthModule } from '@nest-boot/auth';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';

import { Project } from './entities/project.entity.js';
import { ProjectRepository } from './repositories/project.repository.js';
import { ProjectResolver } from './resolvers/project.resolver.js';
import { ProjectRetentionScheduler } from './schedulers/project-retention.scheduler.js';
import { ProjectService } from './services/project.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [ProjectRepository] }),
    CustomFieldModule,
    CustomFieldModule.forFeature([Project]),
    AuthModule,
    GraphQLConnectionModule,
    ScheduleModule,
  ],
  providers: [ProjectService, ProjectResolver, ProjectRetentionScheduler],
  exports: [ProjectService],
})
export class ProjectModule {}
