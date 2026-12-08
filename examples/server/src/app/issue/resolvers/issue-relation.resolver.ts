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
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';

import { CreateIssueRelationInput } from '../dtos/create-issue-relation.input.js';
import { UpdateIssueRelationInput } from '../dtos/update-issue-relation.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationService } from '../services/issue-relation.service.js';

@Resolver(() => IssueRelation)
export class IssueRelationResolver extends mixinAuditResolver() {
  constructor(private readonly issueRelationService: IssueRelationService) {
    super();
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue)
  async issue(@Parent() relation: IssueRelation) {
    return await relation.issue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue)
  async relatedIssue(@Parent() relation: IssueRelation) {
    return await relation.relatedIssue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueRelation)
  async createIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateIssueRelationInput,
  ) {
    return await this.issueRelationService.createIssueRelation(
      workspace,
      input,
    );
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueRelation)
  async updateIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateIssueRelationInput,
  ) {
    return await this.issueRelationService.updateIssueRelation(
      workspace,
      id,
      input,
    );
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => ID)
  async deleteIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueRelationService.deleteIssueRelation(workspace, id);
  }
}
