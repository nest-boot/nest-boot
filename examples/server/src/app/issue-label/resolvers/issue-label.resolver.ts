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
  @Query(() => IssueLabelConnection)
  async labels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(workspace, args);
  }

  @PreAuthorize('read', IssueLabel)
  @Query(() => IssueLabel, { nullable: true })
  async label(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueLabelService.get(workspace, id);
  }

  @PreAuthorize('create', IssueLabel)
  @Mutation(() => IssueLabel)
  async createLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateLabelInput,
  ) {
    return await this.issueLabelService.create(workspace, input);
  }

  @PreAuthorize('update', IssueLabel)
  @Mutation(() => IssueLabel)
  async updateLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateLabelInput,
  ) {
    return await this.issueLabelService.update(workspace, id, input);
  }

  @PreAuthorize('delete', IssueLabel)
  @Mutation(() => ID)
  async deleteLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueLabelService.delete(workspace, id);
  }

  @PreAuthorize('update', Issue)
  @PreAuthorize('read', IssueLabel)
  @Mutation(() => [IssueLabel])
  async setIssueLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: SetIssueLabelsInput,
  ) {
    return await this.issueLabelService.setIssueLabels(workspace, input);
  }
}
