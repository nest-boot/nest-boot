import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { Project } from './entities/project.entity.js';
import { ProjectResolver } from './resolvers/project.resolver.js';
import { ProjectRetentionScheduler } from './schedulers/project-retention.scheduler.js';
import { ProjectService } from './services/project.service.js';

@Module({
  imports: [DatabaseModule.forFeature([Project])],
  providers: [ProjectService, ProjectResolver, ProjectRetentionScheduler],
  exports: [ProjectService],
})
export class ProjectModule {}
