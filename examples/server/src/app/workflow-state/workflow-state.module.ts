import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { WorkflowStateRepository } from './repositories/workflow-state.repository.js';
import { WorkflowStateResolver } from './resolvers/workflow-state.resolver.js';
import { WorkspaceStatesResolver } from './resolvers/workspace-states.resolver.js';
import { WorkflowStateService } from './services/workflow-state.service.js';
import { WorkspaceStatesSubscriber } from './subscribers/workspace-states.subscriber.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [WorkflowStateRepository] }),
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    WorkflowStateService,
    WorkspaceStatesResolver,
    WorkflowStateResolver,
    WorkspaceStatesSubscriber,
  ],
  exports: [WorkflowStateService],
})
export class WorkflowStateModule {}
