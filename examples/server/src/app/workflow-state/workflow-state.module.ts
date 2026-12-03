import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { WorkflowState } from './entities/workflow-state.entity.js';
import { WorkflowStateResolver } from './resolvers/workflow-state.resolver.js';
import { WorkspaceStatesResolver } from './resolvers/workspace-states.resolver.js';
import { WorkflowStateService } from './services/workflow-state.service.js';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature({ entities: [WorkflowState] }),
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    WorkflowStateService,
    WorkspaceStatesResolver,
    WorkflowStateResolver,
  ],
  exports: [WorkflowStateService],
})
export class WorkflowStateModule {}
