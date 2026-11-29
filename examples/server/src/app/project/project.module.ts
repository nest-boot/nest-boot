import { CustomFieldModule } from '@nest-boot/custom-field';
import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { prepareCustomFieldUpdate } from '@/app/common/utils/prepare-custom-field-update.util.js';

import { Project } from './entities/project.entity.js';
import { ProjectResolver } from './resolvers/project.resolver.js';
import { ProjectRetentionScheduler } from './schedulers/project-retention.scheduler.js';
import { ProjectService } from './services/project.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature([Project]),
    CustomFieldModule.forFeature({
      project: { entity: Project, beforeUpdate: prepareCustomFieldUpdate },
    }),
  ],
  providers: [ProjectService, ProjectResolver, ProjectRetentionScheduler],
  exports: [ProjectService],
})
export class ProjectModule {}
