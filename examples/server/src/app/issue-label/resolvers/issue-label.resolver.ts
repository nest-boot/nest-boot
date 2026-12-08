import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Query, Resolver } from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

import { CreateLabelInput } from '../dtos/create-label.input.js';
import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import { SetIssueLabelsInput } from '../dtos/set-issue-labels.input.js';
import { UpdateLabelInput } from '../dtos/update-label.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelService } from '../services/issue-label.service.js';

@Resolver(() => IssueLabel)
export class IssueLabelResolver extends mixinAuditResolver() {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  @PreAuthorize('read', IssueLabel)
  @Query(() => IssueLabelConnection, {
    description:
      'Lists issue labels in the current workspace, ordered by `name` ascending by default.',
  })
  async labels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(workspace, args);
  }

  @PreAuthorize('read', IssueLabel)
  @Query(() => IssueLabel, {
    nullable: true,
    description:
      'Finds an issue label in the current workspace by UUID, or returns null if it does not exist.',
  })
  async label(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLabelService.get(workspace, id);
  }

  @PreAuthorize('create', IssueLabel)
  @Mutation(() => IssueLabel, {
    description: 'Creates a new issue label in the current workspace.',
  })
  async createLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The label details to create.' })
    input: CreateLabelInput,
  ) {
    return await this.issueLabelService.create(workspace, input);
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => IssueLabel, {
    description:
      'Updates an existing issue label by UUID. Omitted fields keep their current values.',
  })
  async updateLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the issue label.',
    })
    input: UpdateLabelInput,
  ) {
    return await this.issueLabelService.update(workspace, id, input);
  }

  @PreAuthorize('delete', IssueLabel)
  @Mutation(() => ID, {
    description:
      'Permanently deletes an issue label from the workspace, removing it from any assigned issues, and returns the deleted label UUID.',
  })
  async deleteLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue label to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLabelService.delete(workspace, id);
  }

  @PreAuthorize('update', Issue)
  @PreAuthorize('read', IssueLabel)
  @Mutation(() => [IssueLabel], {
    description:
      'Replaces the full set of labels assigned to an active issue and returns the resulting labels.',
  })
  async setIssueLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The target issue UUID and replacement label UUIDs.',
    })
    input: SetIssueLabelsInput,
  ) {
    return await this.issueLabelService.setIssueLabels(workspace, input);
  }
}
