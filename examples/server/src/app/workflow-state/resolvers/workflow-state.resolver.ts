import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';

import { CreateWorkflowStateInput } from '../dtos/create-workflow-state.input.js';
import { MoveWorkflowStateInput } from '../dtos/move-workflow-state.input.js';
import { UpdateWorkflowStateInput } from '../dtos/update-workflow-state.input.js';
import { WorkflowState } from '../entities/workflow-state.entity.js';
import { WorkflowStateService } from '../services/workflow-state.service.js';

@Resolver(() => WorkflowState)
export class WorkflowStateResolver {
  constructor(private readonly workflowStateService: WorkflowStateService) {}

  @ResolveField(() => String)
  position(@Parent() state: WorkflowState): string {
    return state.position;
  }

  @Mutation(() => WorkflowState)
  async createWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateWorkflowStateInput,
  ) {
    return await this.workflowStateService.create(workspace, input);
  }

  @Mutation(() => WorkflowState)
  async updateWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateWorkflowStateInput,
  ) {
    return await this.workflowStateService.update(workspace, id, input);
  }

  @Mutation(() => WorkflowState)
  async moveWorkflowState(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: MoveWorkflowStateInput,
  ) {
    return await this.workflowStateService.move(workspace, id, input);
  }
}
