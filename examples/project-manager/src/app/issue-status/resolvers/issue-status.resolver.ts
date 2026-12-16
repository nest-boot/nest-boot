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

import { CreateIssueStatusInput } from '../dtos/create-issue-status.input.js';
import { MoveIssueStatusInput } from '../dtos/move-issue-status.input.js';
import { UpdateIssueStatusInput } from '../dtos/update-issue-status.input.js';
import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusService } from '../services/issue-status.service.js';

@Resolver(() => IssueStatus)
export class IssueStatusResolver {
  constructor(private readonly issueStatusService: IssueStatusService) {}

  @ResolveField(() => String, {
    description:
      'Lexicographical display position of the issue status within its `type` category, with lower values first.',
  })
  position(@Parent() status: IssueStatus): string {
    return status.position;
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => IssueStatus, {
    description:
      'Creates a new issue status in the current workspace. Requires workspace update permission.',
  })
  async createIssueStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The issue status details to create.' })
    input: CreateIssueStatusInput,
  ) {
    return await this.issueStatusService.create(workspace, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => IssueStatus, {
    description:
      'Updates an issue status’s name, color, or description. Requires workspace update permission.',
  })
  async updateIssueStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue status to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the issue status.',
    })
    input: UpdateIssueStatusInput,
  ) {
    return await this.issueStatusService.update(workspace, id, input);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => IssueStatus, {
    description:
      'Reorders an issue status relative to another issue status in the same `type` category. Requires workspace update permission.',
  })
  async moveIssueStatus(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue status to move.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description:
        'Same-category anchor specifying either `beforeId` or `afterId`.',
    })
    input: MoveIssueStatusInput,
  ) {
    return await this.issueStatusService.move(workspace, id, input);
  }
}
