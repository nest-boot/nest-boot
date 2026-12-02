import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { WorkflowState } from './entities/workflow-state.entity.js';
import { WorkflowStateResolver } from './resolvers/workflow-state.resolver.js';
import { WorkspaceStatesResolver } from './resolvers/workspace-states.resolver.js';
import { WorkflowStateService } from './services/workflow-state.service.js';

@Module({
  imports: [DatabaseModule.forFeature({ entities: [WorkflowState] })],
  providers: [
    WorkflowStateService,
    WorkspaceStatesResolver,
    WorkflowStateResolver,
  ],
  exports: [WorkflowStateService],
})
export class WorkflowStateModule {}
