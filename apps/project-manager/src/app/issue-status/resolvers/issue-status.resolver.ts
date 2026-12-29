import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';

import { IssueStatusCreateInput } from '../dtos/issue-status-create.input.js';
import { IssueStatusMoveInput } from '../dtos/issue-status-move.input.js';
import { IssueStatusUpdateInput } from '../dtos/issue-status-update.input.js';
import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusService } from '../services/issue-status.service.js';

@Resolver(() => IssueStatus)
export class IssueStatusResolver {
  constructor(private readonly issueStatusService: IssueStatusService) {}

  @PreAuthorize('write', IssueStatus)
  @Mutation(() => IssueStatus, {
    description:
      'Archives an unused issue status. Reserved statuses and the last active status in a category cannot be archived. Requires `issue-status:write`.',
  })
  async issueStatusArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue status to archive.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueStatusService.setArchived(workspace, id, true);
  }

  @PreAuthorize('write', IssueStatus)
  @Mutation(() => IssueStatus, {
    description:
      'Restores an archived issue status to its category. Requires `issue-status:write`.',
  })
  async issueStatusUnarchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue status to restore.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueStatusService.setArchived(workspace, id, false);
  }

  @ResolveField(() => String, {
    description:
      'Lexicographical display position of the issue status within its `type` category, with lower values first.',
  })
  position(@Parent() status: IssueStatus): string {
    return status.position;
  }

  @PreAuthorize('write', IssueStatus)
  @Mutation(() => IssueStatus, {
    description:
      'Creates a new issue status in the current workspace. Requires `issue-status:write`.',
  })
  async issueStatusCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The issue status details to create.' })
    input: IssueStatusCreateInput,
  ) {
    return await this.issueStatusService.create(workspace, input);
  }

  @PreAuthorize('write', IssueStatus)
  @Mutation(() => IssueStatus, {
    description:
      'Updates an issue status’s name, color, or description. Requires `issue-status:write`.',
  })
  async issueStatusUpdate(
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
    input: IssueStatusUpdateInput,
  ) {
    return await this.issueStatusService.update(workspace, id, input);
  }

  @PreAuthorize('write', IssueStatus)
  @Mutation(() => IssueStatus, {
    description:
      'Reorders an issue status relative to another issue status in the same `type` category. Requires `issue-status:write`.',
  })
  async issueStatusMove(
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
    input: IssueStatusMoveInput,
  ) {
    return await this.issueStatusService.move(workspace, id, input);
  }
}
