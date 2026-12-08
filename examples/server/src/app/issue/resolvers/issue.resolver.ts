import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { WorkspaceFile } from '@nest-boot/file';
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
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

import { CreateIssueInput } from '../dtos/create-issue.input.js';
import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueCountArgs } from '../dtos/issue-count.args.js';
import { IssueRelationConnection } from '../dtos/issue-relation.connection.js';
import { IssueRelationConnectionArgs } from '../dtos/issue-relation-connection.args.js';
import { MoveIssueInput } from '../dtos/move-issue.input.js';
import { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueService } from '../services/issue.service.js';
import { IssueLifecycleService } from '../services/issue-lifecycle.service.js';
import { IssueOrderService } from '../services/issue-order.service.js';
import { IssueRelationService } from '../services/issue-relation.service.js';

@Resolver(() => Issue)
export class IssueResolver extends mixinTrashResolver(
  mixinArchiveResolver(mixinAuditResolver()),
) {
  constructor(
    private readonly issueService: IssueService,
    private readonly issueLifecycleService: IssueLifecycleService,
    private readonly issueOrderService: IssueOrderService,
    private readonly issueRelationService: IssueRelationService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async assignee(
    @Parent() issue: Issue,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(issue.assignee, workspace, member);
  }

  @ResolveField(() => String, { nullable: true })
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

  @ResolveField(() => String)
  position(@Parent() issue: Issue): string {
    return issue.position;
  }

  @ResolveField(() => WorkflowState)
  state(@Parent() issue: Issue): WorkflowState {
    return issue.state.getEntity();
  }

  @ResolveField(() => Project, { nullable: true })
  project(@Parent() issue: Issue): Project | null {
    return issue.project?.getEntity() ?? null;
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, { nullable: true })
  async parent(@Parent() issue: Issue): Promise<Issue | null> {
    if (!issue.parent) {
      return null;
    }
    const parent = await issue.parent.load({
      dataloader: true,
      populate: ['state', 'project'],
    });
    return parent && !parent.trashedAt ? parent : null;
  }

  @ResolveField(() => IssueConnection)
  async children(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listSubIssues(workspace, issue, args);
  }

  @ResolveField(() => IssueRelationConnection)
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

  @ResolveField(() => IssueRelationConnection)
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
  @Query(() => IssueConnection)
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listIssues(workspace, args);
  }

  @PreAuthorize('read', Issue)
  @Query(() => Count)
  async issuesCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueCountArgs,
  ) {
    return await this.issueService.countIssues(workspace, args);
  }

  @PreAuthorize('read', Issue)
  @Query(() => Issue)
  async issue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueService.getIssue(workspace, id);
  }

  @PreAuthorize('create', Issue)
  @Mutation(() => Issue)
  async createIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateIssueInput,
  ) {
    return await this.issueService.createIssue(workspace, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue)
  async updateIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateIssueInput,
  ) {
    return await this.issueService.updateIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue)
  async moveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: MoveIssueInput,
  ) {
    return await this.issueOrderService.moveIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue)
  async moveSubIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: MoveIssueInput,
  ) {
    return await this.issueOrderService.moveSubIssue(workspace, id, input);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue)
  async archiveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueLifecycleService.archiveIssue(workspace, id);
  }

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue)
  async unarchiveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.issueLifecycleService.unarchiveIssue(workspace, id);
  }

  @PreAuthorize('delete', Issue)
  @Mutation(() => ID)
  async deleteIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('permanentlyDelete', { type: () => Boolean, defaultValue: false })
    permanentlyDelete: boolean,
  ) {
    return await this.issueLifecycleService.deleteIssue(
      workspace,
      id,
      permanentlyDelete,
    );
  }
}
