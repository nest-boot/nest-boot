import {
  AuthWorkspace,
  AuthWorkspaceMember,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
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
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { IssueSuggestionReason } from '../dtos/issue-suggestion-reason.object.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueSuggestion } from '../entities/issue-suggestion.entity.js';
import { IssueSuggestionStatus } from '../enums/issue-suggestion-status.enum.js';
import { IssueSuggestionService } from '../services/issue-suggestion.service.js';
import { IssueSuggestionReasonService } from '../services/issue-suggestion-reason.service.js';

@Resolver(() => IssueSuggestion)
export class IssueSuggestionResolver extends mixinAuditResolver() {
  constructor(
    private readonly issueSuggestionService: IssueSuggestionService,
    private readonly issueSuggestionReasonService: IssueSuggestionReasonService,
  ) {
    super();
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      'The member who accepted or dismissed the suggestion manually, if visible. Null for automatic changes.',
  })
  async reviewedBy(
    @Parent() row: IssueSuggestion,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(row.reviewedBy, workspace, member);
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, { description: 'The issue under review.' })
  async issue(@Parent() row: IssueSuggestion) {
    return await row.issue.loadOrFail({ dataloader: true });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => [IssueSuggestionReason], {
    description: 'Evidence visible to the current reviewer.',
  })
  async reasons(@Parent() row: IssueSuggestion) {
    return await this.issueSuggestionReasonService.resolveReasons(
      row.workspace.id,
      row.reasons,
    );
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    nullable: true,
    description: 'Suggested related issue or original issue.',
  })
  async suggestedIssue(@Parent() row: IssueSuggestion) {
    return await row.suggestedIssue?.load({ dataloader: true });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'Proposed assignee.',
  })
  async suggestedAssignee(@Parent() row: IssueSuggestion) {
    return await row.suggestedAssignee?.load({ dataloader: true });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Project, {
    nullable: true,
    description: 'Proposed project.',
  })
  async suggestedProject(@Parent() row: IssueSuggestion) {
    return await row.suggestedProject?.load({ dataloader: true });
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => IssueLabel, {
    nullable: true,
    description: 'One label to add.',
  })
  async suggestedLabel(@Parent() row: IssueSuggestion) {
    return await row.suggestedLabel?.load({ dataloader: true });
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueSuggestion, {
    description:
      'Apply one active suggestion. For similarity, mark the reviewed issue as a duplicate and move attachments to the original.',
  })
  async issueSuggestionAccept(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'ID of the suggestion to apply.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueSuggestionService.decide(
      workspace,
      id,
      IssueSuggestionStatus.ACCEPTED,
    );
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueSuggestion, {
    description:
      'Dismiss a suggestion for all reviewers without changing the issue.',
  })
  async issueSuggestionDismiss(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'ID of the suggestion to dismiss.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('dismissalReason', {
      type: () => String,
      nullable: true,
      description: 'Optional feedback for this suggestion.',
    })
    dismissalReason?: string | null,
  ) {
    return await this.issueSuggestionService.decide(
      workspace,
      id,
      IssueSuggestionStatus.DISMISSED,
      dismissalReason,
    );
  }
}
