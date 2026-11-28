import { AuthWorkspace, Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { WorkflowStateConnection } from '../dtos/workflow-state.connection.js';
import { WorkflowStateConnectionArgs } from '../dtos/workflow-state-connection.args.js';
import { WorkflowStateService } from '../services/workflow-state.service.js';

@Resolver(() => Workspace)
export class WorkspaceStatesResolver {
  constructor(private readonly workflowStateService: WorkflowStateService) {}

  @ResolveField(() => WorkflowStateConnection)
  async states(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
    @Args() args: WorkflowStateConnectionArgs,
  ) {
    return await this.workflowStateService.list(workspace, args, parent.id);
  }
}
