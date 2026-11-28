import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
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

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';
import { SoftDeletableEntityResolver } from '@/app/common/resolvers/soft-deletable-entity.resolver.js';
import { File } from '@/app/file/entities/file.entity.js';
import { FileMarkdownService } from '@/app/file/services/file-markdown.service.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

import { CreateIssueInput } from '../dtos/create-issue.input.js';
import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueCountArgs } from '../dtos/issue-count.args.js';
import { MoveIssueInput } from '../dtos/move-issue.input.js';
import { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueService } from '../services/issue.service.js';

@Resolver(() => Issue)
export class IssueResolver extends SoftDeletableEntityResolver {
  constructor(
    private readonly issueService: IssueService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async archivedBy(
    @Parent() issue: Issue,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(issue.archivedBy, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async assignee(
    @Parent() issue: Issue,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(issue.assignee, workspace, member);
  }

  @ResolveField(() => Date, { nullable: true })
  deletedAt(@Parent() issue: Issue): Date | null {
    return issue.deletedAt;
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
      can('read', File)
      ? await this.fileMarkdownService.sign(workspace.id, description)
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

  @Query(() => IssueConnection)
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listIssues(workspace, args);
  }

  @Query(() => Count)
  async issuesCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueCountArgs,
  ) {
    return await this.issueService.countIssues(workspace, args);
  }

  @Query(() => Issue)
  async issue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.issueService.getIssue(workspace, id);
  }

  @Mutation(() => Issue)
  async createIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateIssueInput,
  ) {
    return await this.issueService.createIssue(workspace, input);
  }

  @Mutation(() => Issue)
  async updateIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateIssueInput,
  ) {
    return await this.issueService.updateIssue(workspace, id, input);
  }

  @Mutation(() => Issue)
  async moveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: MoveIssueInput,
  ) {
    return await this.issueService.moveIssue(workspace, id, input);
  }

  @Mutation(() => Issue)
  async archiveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.issueService.archiveIssue(workspace, id);
  }

  @Mutation(() => Issue)
  async unarchiveIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.issueService.unarchiveIssue(workspace, id);
  }

  @Mutation(() => ID)
  async deleteIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('permanentlyDelete', { type: () => Boolean, defaultValue: false })
    permanentlyDelete: boolean,
  ) {
    return await this.issueService.deleteIssue(
      workspace,
      id,
      permanentlyDelete,
    );
  }
}
