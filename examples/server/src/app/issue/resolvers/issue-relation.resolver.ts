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
  @ResolveField(() => Issue, {
    description:
      'The source issue of the relation. It blocks or duplicates `relatedIssue` when the relation has that type.',
  })
  async issue(@Parent() relation: IssueRelation) {
    return await relation.issue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    description:
      'The target issue of the relation. It is blocked by `issue` for `BLOCKS`, or is the canonical original issue for `DUPLICATE`.',
  })
  async relatedIssue(@Parent() relation: IssueRelation) {
    return await relation.relatedIssue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueRelation, {
    description:
      'Creates a typed relationship between two distinct active issues in the workspace.',
  })
  async createIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The source issue, target issue, and relation type.',
    })
    input: CreateIssueRelationInput,
  ) {
    return await this.issueRelationService.createIssueRelation(
      workspace,
      input,
    );
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueRelation, {
    description:
      'Updates an existing issue relation’s type or connected issues. Omitted fields remain unchanged.',
  })
  async updateIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue relation to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial changes to apply to the issue relation.',
    })
    input: UpdateIssueRelationInput,
  ) {
    return await this.issueRelationService.updateIssueRelation(
      workspace,
      id,
      input,
    );
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => ID, {
    description:
      'Removes an issue relation by UUID without reverting the workflow state of either issue, and returns the deleted relation UUID.',
  })
  async deleteIssueRelation(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the issue relation to delete.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueRelationService.deleteIssueRelation(workspace, id);
  }
}
