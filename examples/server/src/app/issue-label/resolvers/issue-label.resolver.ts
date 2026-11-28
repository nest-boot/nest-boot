import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Query, Resolver } from '@nest-boot/graphql';

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';
import { AuditedEntityResolver } from '@/app/common/resolvers/audited-entity.resolver.js';

import { CreateLabelInput } from '../dtos/create-label.input.js';
import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import { SetIssueLabelsInput } from '../dtos/set-issue-labels.input.js';
import { UpdateLabelInput } from '../dtos/update-label.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelService } from '../services/issue-label.service.js';

@Resolver(() => IssueLabel)
export class IssueLabelResolver extends AuditedEntityResolver {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  @Query(() => IssueLabelConnection)
  async labels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(workspace, args);
  }

  @Query(() => IssueLabel, { nullable: true })
  async label(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.issueLabelService.get(workspace, id);
  }

  @Mutation(() => IssueLabel)
  async createLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateLabelInput,
  ) {
    return await this.issueLabelService.create(workspace, input);
  }

  @Mutation(() => IssueLabel)
  async updateLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateLabelInput,
  ) {
    return await this.issueLabelService.update(workspace, id, input);
  }

  @Mutation(() => ID)
  async deleteLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.issueLabelService.delete(workspace, id);
  }

  @Mutation(() => [IssueLabel])
  async setIssueLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: SetIssueLabelsInput,
  ) {
    return await this.issueLabelService.setIssueLabels(workspace, input);
  }
}
