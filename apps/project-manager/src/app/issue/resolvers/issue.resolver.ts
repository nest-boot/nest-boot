import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import {
  WorkspaceFile,
  WorkspaceFileConnection,
  WorkspaceFileConnectionArgs,
} from '@nest-boot/file';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinArchiveResolver } from '@/app/common/utils/mixin-archive-resolver.util.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { mixinTrashResolver } from '@/app/common/utils/mixin-trash-resolver.util.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueCountArgs } from '../dtos/issue-count.args.js';
import { IssueCreateInput } from '../dtos/issue-create.input.js';
import { IssueHistoryConnection } from '../dtos/issue-history.connection.js';
import { IssueHistoryConnectionArgs } from '../dtos/issue-history-connection.args.js';
import { IssueMoveInput } from '../dtos/issue-move.input.js';
import { IssueRelationConnection } from '../dtos/issue-relation.connection.js';
import { IssueRelationConnectionArgs } from '../dtos/issue-relation-connection.args.js';
import { IssueSuggestionConnection } from '../dtos/issue-suggestion.connection.js';
import { IssueSuggestionConnectionArgs } from '../dtos/issue-suggestion-connection.args.js';
import { IssueUpdateInput } from '../dtos/issue-update.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { CycleService } from '../services/cycle.service.js';
import { IssueService } from '../services/issue.service.js';
import { IssueHistoryService } from '../services/issue-history.service.js';
import { IssueLifecycleService } from '../services/issue-lifecycle.service.js';
import { IssueOrderService } from '../services/issue-order.service.js';
import { IssueRelationService } from '../services/issue-relation.service.js';
import { IssueSuggestionService } from '../services/issue-suggestion.service.js';

@Resolver(() => Issue)
export class IssueResolver extends mixinTrashResolver(
  mixinArchiveResolver(mixinAuditResolver()),
) {
  constructor(
    private readonly cycleService: CycleService,
    private readonly issueSuggestionService: IssueSuggestionService,
    private readonly issueService: IssueService,
    private readonly issueHistoryService: IssueHistoryService,
    private readonly issueLifecycleService: IssueLifecycleService,
    private readonly issueOrderService: IssueOrderService,
    private readonly issueRelationService: IssueRelationService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => IssueSuggestionConnection, {
    description: 'Suggestions visible to the reviewer, active by default.',
  })
  async suggestions(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueSuggestionConnectionArgs,
  ) {
    return await this.issueSuggestionService.list(workspace, issue, args);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      'The workspace member assigned to the issue. Null if unassigned or if the member is no longer visible in the workspace.',
  })
  async assignee(
    @Parent() issue: Issue,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(issue.assignee, workspace, member);
  }

  @ResolveField(() => String, {
    nullable: true,
    description:
      'The issue description in Markdown with embedded workspace file URLs signed on read, or null if no description is stored.',
  })
  async description(
    @Parent() issue: Issue,
    @AuthWorkspace() workspace: Workspace | null,
  ): Promise<string | null> {
    const { description } = issue;
    return description &&
      workspace?.id === issue.workspace.id &&
      can('read', Issue) &&
      can('read', WorkspaceFile)
      ? await this.fileMarkdownService.sign(description)
      : description;
  }

  @ResolveField(() => WorkspaceFileConnection, {
    description:
      'Workspace files referenced by images in the issue description.',
  })
  descriptionFiles(
    @Parent() issue: Issue,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(issue, args);
  }

  @ResolveField(() => String, {
    description:
      'Lexicographical sort key ordering the issue in manually sorted workspace lists, with lower values first.',
  })
  position(@Parent() issue: Issue): string {
    return issue.position;
  }

  @PreAuthorize('read', IssueStatus)
  @ResolveField(() => IssueStatus, {
    description:
      'The issue’s current issue status in the workspace. Its `type` determines lifecycle category and timestamps.',
  })
  async status(@Parent() issue: Issue): Promise<IssueStatus> {
    return await issue.status.loadOrFail({ dataloader: true });
  }

  @PreAuthorize('read', Cycle)
  @ResolveField(() => Cycle, {
    nullable: true,
    description:
      'The planning cycle assigned to the issue, or null when unscheduled.',
  })
  async cycle(@Parent() issue: Issue): Promise<Cycle | null> {
    return issue.cycle
      ? await this.cycleService.loadAssignment(issue.cycle.id)
      : null;
  }

  @PreAuthorize('read', Project)
  @ResolveField(() => Project, {
    nullable: true,
    description:
      'The project that the issue belongs to. Null if the issue is not associated with any project.',
  })
  async project(@Parent() issue: Issue): Promise<Project | null> {
    return (await issue.project?.load({ dataloader: true })) ?? null;
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    nullable: true,
    description:
      'The parent issue. Null if this is a top-level issue or if the parent issue is currently in the trash.',
  })
  async parent(@Parent() issue: Issue): Promise<Issue | null> {
    if (!issue.parent) {
      return null;
    }
    const parent = await issue.parent.load({
      dataloader: true,
    });
    return parent && !parent.trashedAt ? parent : null;
  }

  @ResolveField(() => IssueHistoryConnection, {
    description:
      'Read-only issue snapshots in the current workspace, newest first by default.',
  })
  async history(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueHistoryConnectionArgs,
  ) {
    return await this.issueHistoryService.list(workspace, issue, args);
  }

  @ResolveField(() => IssueConnection, {
    description:
      'Direct sub-issues under this issue, ordered by `subIssuePosition` ascending by default. Read each child’s `children` connection to traverse deeper levels.',
  })
  async children(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listSubIssues(workspace, issue, args);
  }

  @ResolveField(() => IssueRelationConnection, {
    description:
      'Outgoing issue relations where this issue is the source `issue` and the target issue is not in the trash. Also read `inverseRelations` to find incoming and symmetric `RELATED` links.',
  })
  async relations(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueRelationConnectionArgs,
  ) {
    return await this.issueRelationService.listIssueRelations(
      workspace,
      issue,
      'outgoing',
      args,
    );
  }

  @ResolveField(() => IssueRelationConnection, {
    description:
      'Incoming issue relations where this issue is the target `relatedIssue` and the source issue is not in the trash. Combine with `relations` to inspect all links involving this issue.',
  })
  async inverseRelations(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueRelationConnectionArgs,
  ) {
    return await this.issueRelationService.listIssueRelations(
      workspace,
      issue,
      'incoming',
      args,
    );
  }

  @PreAuthorize('read', Issue)
  @Query(() => IssueConnection, {
    description:
      'Lists issues in the current workspace with cursor pagination, sorting, and filtering. Archived and trashed issues are excluded unless `includeArchived` or `includeTrashed` is true.',
  })
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listIssues(workspace, args);
  }

  @PreAuthorize('read', Issue)
  @Query(() => Count, {
    description:
      'Counts issues in the current workspace matching the supplied filter and lifecycle visibility flags.',
  })
  async issuesCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueCountArgs,
  ) {
    return await this.issueService.countIssues(workspace, args);
  }

  @PreAuthorize('read', Issue)
  @Query(() => Issue, {
    description:
      'Finds an issue in the current workspace by UUID, including archived or recoverable trashed issues. Fails with `NOT_FOUND` if the issue does not exist.',
  })
  async issue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueService.getIssue(workspace, id);
  }

  @PreAuthorize('create', Issue)
  @Mutation(() => Issue, {
    description:
      'Creates a new issue in the current workspace and returns it with its assigned sequential `number`.',
  })
  async issueCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The issue details to create.' })
    input: IssueCreateInput,
  ) {
    return await this.issueService.createIssue(workspace, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Updates an active issue by UUID and returns its updated status. Omitted fields keep their current values.',
  })
  async issueUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the issue.',
    })
    input: IssueUpdateInput,
  ) {
    return await this.issueService.updateIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Reorders an active issue in manually sorted workspace lists relative to another active issue.',
  })
  async issueMove(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue to move.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'Anchor position specifying either `beforeId` or `afterId`.',
    })
    input: IssueMoveInput,
  ) {
    return await this.issueOrderService.moveIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Reorders an active sub-issue among its parent’s direct sub-issues without changing its workspace-wide `position`.',
  })
  async subIssueMove(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the sub-issue to move.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description:
        'Sibling sub-issue anchor specifying either `beforeId` or `afterId`.',
    })
    input: IssueMoveInput,
  ) {
    return await this.issueOrderService.moveSubIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Archives an issue and its active descendants. Restore them with `issueUnarchive`. Fails if the issue is currently in the trash.',
  })
  async issueArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue to archive.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLifecycleService.archiveIssue(workspace, id);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Restores a recoverable issue, descendants trashed with it and archived descendants outside inactive projects.',
  })
  async issueUnarchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the archived or trashed issue to restore.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueLifecycleService.unarchiveIssue(workspace, id);
  }

  @PreAuthorize('delete', Issue)
  @Mutation(() => ID, {
    description:
      'Moves an issue and its descendants to the trash for 30-day retention, or permanently deletes it immediately when `permanentlyDelete` is true (requires `issue:manage`) and detaches direct sub-issues to top-level. Returns the UUID of the deleted issue.',
  })
  async issueDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue to delete.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('permanentlyDelete', {
      type: () => Boolean,
      defaultValue: false,
      description:
        'When true, skips the 30-day trash retention period and permanently deletes the issue immediately. Requires `issue:manage`.',
    })
    permanentlyDelete: boolean,
  ) {
    return await this.issueLifecycleService.deleteIssue(
      workspace,
      id,
      permanentlyDelete,
    );
  }
}
