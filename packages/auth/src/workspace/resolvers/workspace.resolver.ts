import { Public } from "@nest-boot/common";
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import {
  type ConnectionArgsInterface,
  Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { BadRequestException } from "@nestjs/common";

import { AuthUser } from "../../core/decorators/auth-user.decorator.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthWorkspace } from "../decorators/auth-workspace.decorator.js";
import { AuthWorkspaceMember } from "../decorators/auth-workspace-member.decorator.js";
import { SelectedWorkspace } from "../decorators/selected-workspace.decorator.js";
import { WorkspaceConnection } from "../dtos/workspace.connection.js";
import { WorkspaceConnectionArgs } from "../dtos/workspace-connection.args.js";
import { WorkspaceCountArgs } from "../dtos/workspace-count.args.js";
import { WorkspaceInvitationConnection } from "../dtos/workspace-invitation.connection.js";
import { WorkspaceInvitationConnectionArgs } from "../dtos/workspace-invitation-connection.args.js";
import { WorkspaceMemberConnection } from "../dtos/workspace-member.connection.js";
import { WorkspaceMemberConnectionArgs } from "../dtos/workspace-member-connection.args.js";
import { WorkspaceMemberCountArgs } from "../dtos/workspace-member-count.args.js";
import { Workspace } from "../entities/workspace.entity.js";
import type { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { CreateWorkspaceInput } from "../inputs/create-workspace.input.js";
import { UpdateWorkspaceInput } from "../inputs/update-workspace.input.js";
import { CreateWorkspacePayload } from "../objects/create-workspace-payload.object.js";
import { DeleteWorkspacePayload } from "../objects/delete-workspace-payload.object.js";
import { LeaveWorkspacePayload } from "../objects/leave-workspace-payload.object.js";
import { UpdateWorkspacePayload } from "../objects/update-workspace-payload.object.js";
import { WorkspaceService } from "../services/workspace.service.js";
import { WorkspaceInvitationService } from "../services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "../services/workspace-member.service.js";

/** Workspace and membership API. */
@Resolver(() => Workspace)
export class WorkspaceResolver {
  /**
   * Creates this resolver.
   * @param workspaceService - Workspace lifecycle.
   * @param workspaceMemberService - Workspace memberships.
   * @param workspaceInvitationService - Workspace invitations.
   */
  constructor(
    readonly workspaceService: WorkspaceService,
    readonly workspaceMemberService: WorkspaceMemberService,
    readonly workspaceInvitationService: WorkspaceInvitationService,
  ) {}

  /**
   * Paginates members of the parent workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated members visible in the workspace.
   */
  @ResolveField(() => WorkspaceMemberConnection)
  async members(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceMemberConnectionArgs })
    args: ConnectionArgsInterface<WorkspaceMember>,
  ) {
    return await this.workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
      workspace,
      args,
    );
  }

  /**
   * Counts members of the parent workspace using the list's scope.
   * @param workspace - The parent workspace.
   * @param args - The search and filter arguments.
   * @returns The bounded workspace member count.
   */
  @ResolveField(() => Count)
  async membersCount(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceMemberCountArgs })
    args: CountArgsInterface<WorkspaceMember>,
  ): Promise<Count> {
    return await this.workspaceMemberService.getWorkspaceMemberCount(
      workspace,
      args,
    );
  }

  /**
   * Paginates workspace invitations with authorization and querying handled by the service.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated invitations visible to the current principal.
   */
  @ResolveField(() => WorkspaceInvitationConnection)
  async invitations(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceInvitationConnectionArgs })
    args: ConnectionArgsInterface<WorkspaceInvitation>,
  ) {
    return await this.workspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(
      workspace,
      args,
    );
  }

  /**
   * Lists workspaces through the explicit platform administration boundary.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of workspaces authorized for platform access.
   */
  @Query(() => WorkspaceConnection)
  workspaces(
    @Args({ type: () => WorkspaceConnectionArgs })
    args: ConnectionArgsInterface<Workspace>,
  ) {
    return this.workspaceService.getPlatformWorkspaceConnection(args);
  }

  /**
   * Counts workspaces visible to platform administrators.
   * @param args - The search and filter arguments.
   * @returns The bounded workspace count.
   */
  @Query(() => Count)
  async workspacesCount(
    @Args({ type: () => WorkspaceCountArgs })
    args: CountArgsInterface<Workspace>,
  ): Promise<Count> {
    return await this.workspaceService.getPlatformWorkspaceCount(args);
  }

  /**
   * Reads any workspace only with a platform read permission.
   * @param id - Identifier of the target record.
   * @returns Authorized workspace, or null when it is unavailable.
   */
  @Query(() => Workspace, { nullable: true })
  platformWorkspace(@Args("id", { type: () => ID }) id: string) {
    return this.workspaceService.getPlatformWorkspace(id);
  }

  /**
   * Updates any workspace only with the platform write permission.
   * @param id - Identifier of the target record.
   * @param input - Requested metadata and permission changes.
   * @returns Persisted workspace after the platform-authorized change.
   */
  @Mutation(() => Workspace)
  updatePlatformWorkspace(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: UpdateWorkspaceInput,
  ) {
    return this.workspaceService.updatePlatformWorkspace(id, input);
  }

  /**
   * Deletes any workspace only with the platform delete permission.
   * @param id - Identifier of the target record.
   * @returns Metadata of the deleted workspace.
   */
  @Mutation(() => Workspace)
  deletePlatformWorkspace(@Args("id", { type: () => ID }) id: string) {
    return this.workspaceService.deletePlatformWorkspace(id);
  }

  /**
   * Returns the workspace selected for the current request.
   * @param workspace - Selected target, independent of authentication or membership.
   * @returns Current workspace, or null when none is selected.
   */
  @Public()
  @Query(() => Workspace, { nullable: true })
  selectedWorkspace(
    @SelectedWorkspace() workspace: Workspace | null,
  ): Workspace | null {
    return workspace;
  }

  /**
   * Returns the authenticated workspace scope for this request.
   * @param workspace - Selected workspace backed by effective membership or system grants.
   * @returns Authenticated workspace, or null when selection has no private scope.
   */
  @Public()
  @Query(() => Workspace, { nullable: true })
  currentWorkspace(
    @AuthWorkspace() workspace: Workspace | null,
  ): Workspace | null {
    return workspace;
  }

  /**
   * Returns a workspace by ID or URL slug.
   * @param id - Workspace identifier.
   * @param slug - Workspace URL slug.
   * @param user - The user whose account is being accessed.
   * @returns Matching workspace, or null when not found.
   */
  @Query(() => Workspace, { nullable: true })
  async workspace(
    @Args("id", { type: () => ID, nullable: true }) id: string | null,
    @Args("slug", { type: () => String, nullable: true }) slug: string | null,
    @AuthUser() user: User,
  ): Promise<Workspace | null> {
    if (id != null && slug == null) {
      return await this.workspaceService.getUserWorkspace(id, user);
    }
    if (slug != null && id == null) {
      return await this.workspaceService.getUserWorkspaceBySlug(slug, user);
    }
    throw new BadRequestException("Provide exactly one of id or slug");
  }

  /**
   * Checks whether a workspace already uses a slug.
   * @param slug - Requested workspace slug.
   * @param user - Authenticated user making the request.
   * @returns Whether a workspace already uses the slug.
   */
  @Query(() => Boolean, { complexity: 1 })
  async workspaceExists(
    @Args("slug", { type: () => String }) slug: string,
    @AuthUser() user: User,
  ): Promise<boolean> {
    return await this.workspaceService.slugExists(slug, user);
  }

  /**
   * Creates a workspace for the current user.
   * @param user - Currently authenticated user.
   * @param input - Workspace creation input.
   * @returns Created workspace identifier; subsequent requests must explicitly select it.
   */
  @Mutation(() => CreateWorkspacePayload)
  async createWorkspace(
    @AuthUser() user: User,
    @Args("input") input: CreateWorkspaceInput,
  ): Promise<CreateWorkspacePayload> {
    const workspace = await this.workspaceService.createWorkspace(user, input);
    return { id: workspace.id };
  }

  /**
   * Updates the current workspace.
   * @param id - Current workspace identifier.
   * @param input - Workspace update input.
   * @returns Updated workspace identifier.
   */
  @Mutation(() => UpdateWorkspacePayload)
  async updateWorkspace(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: UpdateWorkspaceInput,
  ): Promise<UpdateWorkspacePayload> {
    const workspace = await this.workspaceService.updateWorkspace(id, input);
    return { id: workspace.id };
  }

  /**
   * Soft-deletes the current workspace.
   * @param id - Current workspace identifier.
   * @returns Identifier of the permanently deleted workspace.
   */
  @Mutation(() => DeleteWorkspacePayload)
  async deleteWorkspace(
    @Args("id", { type: () => ID }) id: string,
  ): Promise<DeleteWorkspacePayload> {
    const workspace = await this.workspaceService.deleteWorkspace(id);
    return { id: workspace.id };
  }

  /**
   * Leaves the workspace and returns the removed member's ID.
   * @param member - The workspace membership to inspect or change.
   * @returns Identifier of the removed membership.
   */
  @Mutation(() => LeaveWorkspacePayload)
  async leaveWorkspace(
    @AuthWorkspaceMember() member: WorkspaceMember,
  ): Promise<LeaveWorkspacePayload> {
    const removed = await this.workspaceMemberService.leaveWorkspace(member);
    return { memberId: removed.id };
  }
}
