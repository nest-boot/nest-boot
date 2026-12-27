import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';

import { ProjectLabelRepository } from './repositories/project-label.repository.js';
import { ProjectLabelResolver } from './resolvers/project-label.resolver.js';
import { ProjectLabelsResolver } from './resolvers/project-labels.resolver.js';
import { ProjectLabelService } from './services/project-label.service.js';

@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [LabelGroupType] }),
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    ProjectLabelRepository,
    ProjectLabelService,
    ProjectLabelResolver,
    ProjectLabelsResolver,
  ],
  exports: [ProjectLabelService],
})
export class ProjectLabelModule {}
