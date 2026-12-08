import { AuthWorkspace, PreAuthorize, Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';

import { CreateWorkflowStateInput } from '../dtos/create-workflow-state.input.js';
import { MoveWorkflowStateInput } from '../dtos/move-workflow-state.input.js';
import { UpdateWorkflowStateInput } from '../dtos/update-workflow-state.input.js';
import { WorkflowState } from '../entities/workflow-state.entity.js';
import { WorkflowStateService } from '../services/workflow-state.service.js';

@Resolver(() => WorkflowState)
export class WorkflowStateResolver {
  constructor(private readonly workflowStateService: WorkflowStateService) {}

  @ResolveField(() => String, {
    description:
      'Lexicographical display position of the workflow state within its `type` category, with lower values first.',
  })
  position(@Parent() state: WorkflowState): string {
    return state.position;
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => WorkflowState, {
    description:
      'Creates a new workflow state in the current workspace. Requires workspace update permission.',
  })
  async createWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The workflow state details to create.' })
    input: CreateWorkflowStateInput,
  ) {
    return await this.workflowStateService.create(workspace, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => WorkflowState, {
    description:
      'Updates a workflow state’s name, color, or description. Requires workspace update permission.',
  })
  async updateWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the workflow state to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the workflow state.',
    })
    input: UpdateWorkflowStateInput,
  ) {
    return await this.workflowStateService.update(workspace, id, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => WorkflowState, {
    description:
      'Reorders a workflow state relative to another workflow state in the same `type` category. Requires workspace update permission.',
  })
  async moveWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the workflow state to move.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description:
        'Same-category anchor specifying either `beforeId` or `afterId`.',
    })
    input: MoveWorkflowStateInput,
  ) {
    return await this.workflowStateService.move(workspace, id, input);
  }
}
